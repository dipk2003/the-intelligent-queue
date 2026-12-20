import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import {
  PostgresStore,
  type SqlConnection,
  type SqlPool,
} from "../lib/postgres-store";
import { QueueStore, QueueError } from "../lib/store";
import { MINUTE } from "../lib/queue";

const NOW = Date.parse("2026-12-20T04:00:00Z");

// PGlite executes the PostgreSQL SQL engine locally. Network/pool concurrency is
// verified separately against the deployed service, not simulated by this adapter.
class TestPool implements SqlPool {
  database = new PGlite();
  failEvents = false;
  async connect(): Promise<SqlConnection> {
    return {
      query: async (sql, values) => {
        if (this.failEvents && sql.startsWith("INSERT INTO queue_events"))
          throw new Error("Simulated event write failure");
        const result = await this.database.query<Record<string, unknown>>(
          sql,
          values,
        );
        return {
          rows: result.rows,
          rowCount: result.affectedRows ?? result.rows.length,
        };
      },
      release() {},
    };
  }
  async end() {
    await this.database.close();
  }
}

test(
  "PostgreSQL seed and lifecycle match SQLite results, including pause preservation",
  { timeout: 30000 },
  async () => {
    const pg = new PostgresStore(new TestPool(), () => NOW);
    const sqlite = new QueueStore(":memory:", () => NOW);
    try {
      await pg.initialize();
      sqlite.seed();
      assert.deepEqual(await pg.snapshot(), sqlite.snapshot());
      await pg.initialize();
      assert.equal((await pg.snapshot()).visits.length, 8);
      for (const input of [
        {
          token: "PG-EARLY",
          type: "appointment" as const,
          serviceId: "blood",
          appointmentAt: new Date(NOW + 60 * MINUTE).toISOString(),
        },
        {
          token: "PG-LATE",
          type: "appointment" as const,
          serviceId: "blood",
          appointmentAt: new Date(NOW - 20 * MINUTE).toISOString(),
        },
        {
          token: "PG-URGENT",
          type: "walk_in" as const,
          serviceId: "blood",
          urgent: true,
        },
      ])
        assert.deepEqual(await pg.checkIn(input), sqlite.checkIn(input));
      const assigned = await pg.callNext("s1", 0);
      assert.deepEqual(assigned, sqlite.callNext("s1", 0));
      assert.equal(assigned.visit?.token, "IQ-104");
      assert.deepEqual(
        await pg.setPaused("s1", true, 1),
        sqlite.setPaused("s1", true, 1),
      );
      assert.deepEqual(
        await pg.complete(assigned.visit!.id),
        sqlite.complete(assigned.visit!.id),
      );
      assert.deepEqual(await pg.snapshot(), sqlite.snapshot());
      assert.equal((await pg.snapshot()).stations[0].paused, true);
      await assert.rejects(pg.callNext("s1", 3), /paused/);
      assert.deepEqual(
        await pg.setPaused("s1", false, 3),
        sqlite.setPaused("s1", false, 3),
      );
      const urgent = await pg.callNext("s1", 4);
      assert.deepEqual(urgent, sqlite.callNext("s1", 4));
      assert.equal(urgent.visit?.token, "PG-URGENT");
      await pg.complete(urgent.visit!.id);
      sqlite.complete(urgent.visit!.id);
      const aged = await pg.callNext("s1", 6);
      assert.deepEqual(aged, sqlite.callNext("s1", 6));
      assert.equal(aged.visit?.token, "IQ-101");
      assert.deepEqual(await pg.snapshot(), sqlite.snapshot());
    } finally {
      await pg.close();
      sqlite.close();
    }
  },
);

test(
  "PostgreSQL rejects duplicate tokens, stale versions, busy and paused stations",
  { timeout: 30000 },
  async () => {
    const pg = new PostgresStore(new TestPool(), () => NOW);
    try {
      await pg.initialize();
      await assert.rejects(
        pg.checkIn({ token: "IQ-101", serviceId: "blood", type: "walk_in" }),
        (e: unknown) => e instanceof QueueError && e.status === 409,
      );
      await assert.rejects(
        pg.checkIn({ token: "PG-01", serviceId: "unknown", type: "walk_in" }),
        /available service/,
      );
      await assert.rejects(pg.callNext("s2", 0), /busy/);
      await assert.rejects(pg.callNext("s3", 0), /paused/);
      await pg.callNext("s1", 0);
      await assert.rejects(
        pg.callNext("s1", 0),
        (e: unknown) => e instanceof QueueError && e.status === 409,
      );
      await assert.rejects(pg.setPaused("s1", true, 0), /Queue changed/);
      await assert.rejects(
        pg.complete(999),
        (e: unknown) => e instanceof QueueError && e.status === 404,
      );
      assert.equal(
        (await pg.snapshot()).visits.filter(
          (v) => v.stationId === "s1" && v.status === "in_service",
        ).length,
        1,
      );
    } finally {
      await pg.close();
    }
  },
);

test(
  "PostgreSQL rolls back assignment and station version when the event write fails",
  { timeout: 30000 },
  async () => {
    const pool = new TestPool(),
      pg = new PostgresStore(pool, () => NOW);
    try {
      await pg.initialize();
      const before = await pg.snapshot();
      pool.failEvents = true;
      await assert.rejects(pg.callNext("s1", 0), /event write failure/);
      pool.failEvents = false;
      assert.deepEqual(await pg.snapshot(), before);
      assert.equal((await pg.callNext("s1", 0)).visit?.token, "IQ-104");
    } finally {
      await pg.close();
    }
  },
);

test(
  "PostgreSQL explains no match and retains state across store initialization",
  { timeout: 30000 },
  async () => {
    const pool = new TestPool(),
      pg = new PostgresStore(pool, () => NOW);
    try {
      await pg.initialize();
      const client = await pool.connect();
      await client.query("DELETE FROM queue_events");
      await client.query("DELETE FROM visits");
      await pg.checkIn({
        token: "PG-EARLY",
        type: "appointment",
        serviceId: "ecg",
        appointmentAt: new Date(NOW + 60 * MINUTE).toISOString(),
      });
      const result = await pg.callNext("s1", 0);
      assert.equal(result.visit, null);
      assert.match(result.reason, /none is eligible/);
      const before = await pg.snapshot();
      const reconnected = new PostgresStore(pool, () => NOW);
      await reconnected.initialize();
      assert.deepEqual(await reconnected.snapshot(), before);
      await pg.health();
    } finally {
      await pg.close();
    }
  },
);
