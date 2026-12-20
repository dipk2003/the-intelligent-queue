import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import type { Snapshot } from "../lib/types";

async function main() {
  const argument = process.argv[2];
  if (!argument)
    throw new Error(
      "Usage: npm run verify:deployment -- https://your-service.onrender.com [--after-redeploy]",
    );
  const base = new URL(argument).origin;
  const artifact = "artifacts/deployment-check.json";
  async function request(path: string, body?: Record<string, unknown>) {
    const response = await fetch(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        "Content-Type": "application/json",
        ...(body ? { Origin: base } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(70_000),
    });
    return { status: response.status, body: await response.json() };
  }
  const health = await request("/api/health");
  assert.equal(health.status, 200);
  assert.equal(health.body.storage, "postgresql");
  const home = await fetch(base, { signal: AbortSignal.timeout(70_000) });
  assert.equal(home.status, 200);
  assert.match(await home.text(), /id="reception-title"/);
  const initial = (await request("/api/queue")).body as Snapshot;

  if (process.argv.includes("--after-redeploy")) {
    const before = JSON.parse(readFileSync(artifact, "utf8"));
    assert.equal(base, before.url);
    assert.equal(initial.seededAt, before.seededAt);
    const preserved = initial.visits.find((v) => v.token === before.token);
    assert.equal(preserved?.id, before.visitId);
    assert.equal(preserved?.status, "done");
    assert.equal(
      initial.stations.find((s) => s.id === "s3")?.paused,
      before.stationPaused,
    );
    console.log(
      "PASS: PostgreSQL state, completed visit and station setting survived web-service redeploy.",
    );
    return;
  }

  const original = initial.stations.find((s) => s.id === "s3")!;
  assert.equal(
    original.activeVisit,
    null,
    "Use an idle consultation station for this fictional smoke test.",
  );
  const token = `LIVE-${Date.now().toString(36).toUpperCase()}`;
  const checkin = await request("/api/queue", {
    action: "check_in",
    visit: { token, type: "walk_in", serviceId: "consult", urgent: true },
  });
  assert.equal(checkin.status, 200);
  let station = checkin.body.snapshot.stations.find(
    (s: { id: string }) => s.id === "s3",
  );
  if (station.paused) {
    const reopened = await request("/api/queue", {
      action: "set_paused",
      stationId: station.id,
      version: station.version,
      paused: false,
    });
    assert.equal(reopened.status, 200);
    station = reopened.body.snapshot.stations.find(
      (s: { id: string }) => s.id === "s3",
    );
  }
  const results = await Promise.all(
    [1, 2].map(() =>
      request("/api/queue", {
        action: "call_next",
        stationId: "s3",
        version: station.version,
      }),
    ),
  );
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  const winner = results.find((r) => r.status === 200)!;
  assert.equal(winner.body.result.visit.token, token);
  const visitId = winner.body.result.visit.id;
  station = winner.body.snapshot.stations.find(
    (s: { id: string }) => s.id === "s3",
  );
  if (original.paused) {
    const paused = await request("/api/queue", {
      action: "set_paused",
      stationId: "s3",
      version: station.version,
      paused: true,
    });
    assert.equal(paused.status, 200);
  }
  const completed = await request("/api/queue", {
    action: "complete",
    visitId,
  });
  assert.equal(completed.status, 200);
  assert.equal(completed.body.result.visit.status, "done");
  assert.equal(
    completed.body.snapshot.stations.find((s: { id: string }) => s.id === "s3")
      .paused,
    original.paused,
  );
  mkdirSync("artifacts", { recursive: true });
  writeFileSync(
    artifact,
    JSON.stringify(
      {
        url: base,
        checkedAt: new Date().toISOString(),
        seededAt: initial.seededAt,
        token,
        visitId,
        stationPaused: original.paused,
        checks: [
          "homepage",
          "PostgreSQL health",
          "check-in",
          "concurrent call-next: 200/409",
          "pause preservation",
          "completion",
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS: homepage, PostgreSQL health, check-in, concurrent assignment, pause and completion.",
  );
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
