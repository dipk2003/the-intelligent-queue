import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fork } from "node:child_process";
import { QueueStore, QueueError } from "../lib/store";
import { MINUTE } from "../lib/queue";
const NOW = Date.parse("2026-12-20T04:00:00Z");
function setup() {
  const store = new QueueStore(":memory:", () => NOW);
  store.seed();
  return store;
}
test("seed is repeatable and preserves existing data", () => {
  const s = setup();
  try {
    s.seed();
    assert.equal(s.snapshot().visits.length, 8);
    assert.equal(s.snapshot().events.length, 1);
  } finally {
    s.close();
  }
});
test("station assignment persists a matching urgent visit and event atomically", () => {
  const s = setup();
  try {
    const result = s.callNext("s1", 0);
    assert.equal(result.visit?.token, "IQ-104");
    assert.match(result.reason, /urgency/);
    const snap = s.snapshot();
    assert.equal(snap.stations[0].activeVisit?.id, result.visit?.id);
    assert.equal(snap.events[0].action, "called_next");
  } finally {
    s.close();
  }
});
test("paused and busy stations cannot assign", () => {
  const s = setup();
  try {
    assert.throws(() => s.callNext("s3", 0), /paused/);
    assert.throws(() => s.callNext("s2", 0), /busy/);
    assert.equal(
      s.snapshot().visits.filter((v) => v.status === "in_service").length,
      1,
    );
  } finally {
    s.close();
  }
});
test("stale station version returns conflict and does not assign twice", () => {
  const s = setup();
  try {
    s.callNext("s1", 0);
    assert.throws(
      () => s.callNext("s1", 0),
      (e: unknown) =>
        e instanceof QueueError &&
        e.status === 409 &&
        /refresh/.test(e.message),
    );
  } finally {
    s.close();
  }
});
test("completion releases station while preserving pause state", () => {
  const s = setup();
  try {
    const v = s.callNext("s1", 0).visit!;
    s.setPaused("s1", true, 1);
    s.complete(v.id);
    const st = s.snapshot().stations[0];
    assert.equal(st.paused, true);
    assert.equal(st.activeVisit, null);
    assert.throws(() => s.callNext("s1", st.version), /paused/);
    assert.throws(() => s.complete(v.id), /no longer/);
  } finally {
    s.close();
  }
});
test("reopening preserves queued patients and active visits", () => {
  const s = setup();
  try {
    const before = s.snapshot().visits;
    s.setPaused("s3", false, 0);
    assert.deepEqual(s.snapshot().visits, before);
    assert.equal(s.callNext("s3", 1).visit?.token, "IQ-105");
  } finally {
    s.close();
  }
});
test("checking in validates tokens, duplicates, urgency, booking and service", () => {
  const s = setup();
  try {
    const base = {
      token: "NEW-01",
      serviceId: "blood",
      type: "walk_in" as const,
    };
    assert.equal(s.checkIn(base).status, "waiting");
    assert.throws(() => s.checkIn(base), /already/);
    assert.throws(
      () => s.checkIn({ ...base, token: "<script>" }),
      /fictional token/,
    );
    assert.throws(
      () => s.checkIn({ ...base, token: "NEW-02", serviceId: "unknown" }),
      /available service/,
    );
    assert.throws(
      () =>
        s.checkIn({
          ...base,
          token: "NEW-02",
          type: "appointment",
          appointmentAt: "bad date",
        }),
      /valid appointment/,
    );
    assert.throws(
      () => s.checkIn({ ...base, urgent: "yes" as unknown as boolean }),
      /boolean/,
    );
  } finally {
    s.close();
  }
});
test("server calculates early and late eligibility and urgency", () => {
  const s = setup();
  try {
    const early = s.checkIn({
      token: "EARLY-01",
      type: "appointment",
      appointmentAt: new Date(NOW + 60 * MINUTE).toISOString(),
      serviceId: "blood",
    });
    assert.equal(early.eligibleAt, NOW + 45 * MINUTE);
    const urgent = s.checkIn({
      token: "URGENT-01",
      type: "appointment",
      appointmentAt: new Date(NOW + 60 * MINUTE).toISOString(),
      serviceId: "blood",
      urgent: true,
    });
    assert.equal(urgent.eligibleAt, NOW);
  } finally {
    s.close();
  }
});
test("no match explains early and incompatible queues without moving patients", () => {
  const s = setup();
  try {
    s.db.exec("DELETE FROM queue_events; DELETE FROM visits;");
    s.checkIn({
      token: "EARLY-01",
      type: "appointment",
      appointmentAt: new Date(NOW + 60 * MINUTE).toISOString(),
      serviceId: "ecg",
    });
    assert.match(s.callNext("s1", 0).reason, /none is eligible/);
    assert.equal(s.callNext("s1", 0).visit, null);
    s.setPaused("s3", false, 0);
    assert.match(s.callNext("s3", 1).reason, /No waiting patient/);
  } finally {
    s.close();
  }
});
test("database constraints independently prevent double-booked station and token", () => {
  const s = setup();
  try {
    assert.throws(
      () =>
        s.db
          .prepare(
            "UPDATE visits SET station_id='s2',started_at=?,status='in_service' WHERE token='IQ-101'",
          )
          .run(NOW),
      /UNIQUE/,
    );
    assert.throws(
      () => s.db.exec("UPDATE visits SET token='IQ-101' WHERE token='IQ-102'"),
      /UNIQUE/,
    );
  } finally {
    s.close();
  }
});
test("process restart preserves visits, paused state, timestamps and events", () => {
  const dir = mkdtempSync(join(tmpdir(), "iq-persist-"));
  const path = join(dir, "queue.db");
  try {
    let s = new QueueStore(path, () => NOW);
    s.seed();
    s.callNext("s1", 0);
    s.setPaused("s1", true, 1);
    const before = s.snapshot();
    s.close();
    s = new QueueStore(path, () => NOW);
    s.seed();
    assert.deepEqual(s.snapshot(), before);
    s.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
async function race(path: string, stationIds: string[]) {
  const children = stationIds.map((id) =>
    fork(resolve("tests/race-worker.ts"), [path, id, "0", String(NOW)], {
      execArgv: ["--import", "tsx"],
      stdio: ["ignore", "ignore", "pipe", "ipc"],
    }),
  );
  const outputs = children.map(
    (c) =>
      new Promise<{ ok: boolean; status?: number; visitId?: number | null }>(
        (resolveResult, reject) => {
          c.on("message", (m) => {
            if (m !== "ready") resolveResult(m as { ok: boolean });
          });
          c.on("error", reject);
          c.on("exit", (code) => {
            if (code) reject(new Error(`worker exit ${code}`));
          });
        },
      ),
  );
  try {
    await Promise.all(
      children.map(
        (c) => new Promise<void>((r) => c.once("message", () => r())),
      ),
    );
    for (const c of children) c.send("go");
    return await Promise.all(outputs);
  } finally {
    for (const c of children) c.kill();
  }
}
test(
  "two simultaneous processes calling the same station yield one success and one conflict",
  { timeout: 15000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "iq-race-")),
      path = join(dir, "queue.db");
    try {
      const s = new QueueStore(path, () => NOW);
      s.seed();
      s.close();
      const results = await race(path, ["s1", "s1"]);
      assert.equal(results.filter((r) => r.ok).length, 1);
      assert.equal(results.find((r) => !r.ok)?.status, 409);
      const check = new QueueStore(path);
      assert.equal(
        check
          .snapshot()
          .visits.filter(
            (v) => v.stationId === "s1" && v.status === "in_service",
          ).length,
        1,
      );
      check.close();
    } finally {
      rmSync(dir, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    }
  },
);
test(
  "two simultaneous stations cannot take the same only remaining patient",
  { timeout: 15000 },
  async () => {
    const dir = mkdtempSync(join(tmpdir(), "iq-race-")),
      path = join(dir, "queue.db");
    try {
      const s = new QueueStore(path, () => NOW);
      s.seed();
      s.db.exec("DELETE FROM queue_events; DELETE FROM visits;");
      s.checkIn({ token: "ONLY-01", type: "walk_in", serviceId: "blood" });
      s.close();
      const results = await race(path, ["s1", "s2"]);
      assert.equal(results.filter((r) => r.visitId).length, 1);
      const check = new QueueStore(path);
      assert.equal(
        check.snapshot().visits.filter((v) => v.status === "in_service").length,
        1,
      );
      check.close();
    } finally {
      rmSync(dir, {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 100,
      });
    }
  },
);
