import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { QueueError } from "./queue-error";
import { parseCheckIn } from "./check-in-input";
import { visitFromRow } from "./visit-row";
import { eligibility, MINUTE, selectNext, selectionReason } from "./queue";
import type {
  CheckInInput,
  QueueEvent,
  Service,
  Snapshot,
  Station,
  Visit,
} from "./types";

type Row = Record<string, unknown>;
export interface SqlConnection {
  query(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Row[]; rowCount: number | null }>;
  release(): void;
}
export interface SqlPool {
  connect(): Promise<SqlConnection>;
  end(): Promise<void>;
}

export class PostgresStore {
  constructor(
    private pool: SqlPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: 5,
      connectionTimeoutMillis: 10_000,
      idleTimeoutMillis: 30_000,
    }),
    private clock = Date.now,
  ) {}

  private async transaction<T>(
    write: boolean,
    work: (client: SqlConnection) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query(
        write ? "BEGIN" : "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY",
      );
      // One clinic queue is one serialization boundary, including calls on different stations.
      if (write)
        await client.query(
          "SELECT value FROM metadata WHERE key='queue_lock' FOR UPDATE",
        );
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      if (
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "23505"
      )
        throw new QueueError("Queue changed; refresh and try again.", 409);
      throw error;
    } finally {
      client.release();
    }
  }

  async initialize() {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(730214)");
      const migration = readFileSync(
        resolve("migrations/002_postgres.sql"),
        "utf8",
      );
      for (const statement of migration
        .split(";")
        .map((s) => s.trim())
        .filter(Boolean))
        await client.query(statement);
      const seeded = await client.query(
        "SELECT value FROM metadata WHERE key='seeded_at'",
      );
      if (!seeded.rows.length) await this.seed(client);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  private async event(
    client: SqlConnection,
    at: number,
    action: string,
    visitId: number | null,
    stationId: string | null,
    reason: string,
  ) {
    await client.query(
      "INSERT INTO queue_events(at,action,visit_id,station_id,reason) VALUES($1,$2,$3,$4,$5)",
      [at, action, visitId, stationId, reason],
    );
  }

  private async seed(client: SqlConnection) {
    const now = this.clock();
    for (const values of [
      ["blood", "Blood collection", 10],
      ["ecg", "ECG", 15],
      ["consult", "Consultation", 20],
    ])
      await client.query("INSERT INTO services VALUES($1,$2,$3)", values);
    for (const values of [
      ["s1", "Station 01", "Collection & diagnostics", 0],
      ["s2", "Station 02", "Blood collection", 0],
      ["s3", "Station 03", "Doctor consultation", 1],
    ])
      await client.query(
        "INSERT INTO stations(id,name,description,paused) VALUES($1,$2,$3,$4)",
        values,
      );
    for (const values of [
      ["s1", "blood"],
      ["s1", "ecg"],
      ["s2", "blood"],
      ["s3", "consult"],
    ])
      await client.query(
        "INSERT INTO station_capabilities VALUES($1,$2)",
        values,
      );
    const samples: [string, string, string, number, number | null, boolean?][] =
      [
        ["IQ-104", "ecg", "walk_in", 8, null, true],
        ["IQ-101", "blood", "walk_in", 72, null],
        ["IQ-102", "blood", "appointment", 12, 2],
        ["IQ-103", "ecg", "appointment", 35, 50],
        ["IQ-105", "consult", "walk_in", 24, null],
        ["IQ-106", "blood", "appointment", 10, -30],
        ["IQ-107", "blood", "walk_in", 18, null],
        ["IQ-108", "blood", "walk_in", 16, null],
      ];
    for (const [
      token,
      service,
      type,
      ago,
      booking,
      urgent = false,
    ] of samples) {
      const arrival = now - ago * MINUTE,
        appointment = booking === null ? null : now + booking * MINUTE;
      await client.query(
        "INSERT INTO visits(token,service_id,type,checked_in_at,appointment_at,eligible_at,urgent,status) VALUES($1,$2,$3,$4,$5,$6,$7,'waiting')",
        [
          token,
          service,
          type,
          arrival,
          appointment,
          eligibility(type, arrival, appointment, urgent),
          Number(urgent),
        ],
      );
    }
    await client.query(
      "UPDATE visits SET status='in_service',station_id='s2',started_at=$1,reason='Walk-in matched to blood collection before the current queue.' WHERE token='IQ-108'",
      [now - 5 * MINUTE],
    );
    await client.query("INSERT INTO metadata VALUES('seeded_at',$1)", [
      String(now),
    ]);
    await this.event(
      client,
      now,
      "demo_seeded",
      null,
      null,
      "Fictional morning loaded: urgent, long wait, early and late appointments, busy and paused stations.",
    );
  }

  async snapshot(): Promise<Snapshot> {
    return this.transaction(false, async (client) => {
      const now = this.clock();
      const visits = (
        await client.query("SELECT * FROM visits ORDER BY id")
      ).rows.map(visitFromRow);
      const stationRows = (
        await client.query("SELECT * FROM stations ORDER BY id")
      ).rows;
      const capabilities = (
        await client.query(
          "SELECT * FROM station_capabilities ORDER BY service_id",
        )
      ).rows;
      const stations: Station[] = stationRows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        description: String(r.description),
        paused: !!r.paused,
        version: Number(r.version),
        capabilities: capabilities
          .filter((c) => c.station_id === r.id)
          .map((c) => String(c.service_id)),
        activeVisit:
          visits.find(
            (v) => v.stationId === r.id && v.status === "in_service",
          ) || null,
      }));
      const services: Service[] = (
        await client.query("SELECT * FROM services ORDER BY id")
      ).rows.map((r) => ({
        id: String(r.id),
        name: String(r.name),
        durationMinutes: Number(r.duration_minutes),
      }));
      const events: QueueEvent[] = (
        await client.query(
          "SELECT e.*,v.token FROM queue_events e LEFT JOIN visits v ON v.id=e.visit_id ORDER BY e.id DESC LIMIT 80",
        )
      ).rows.map((r) => ({
        id: Number(r.id),
        at: Number(r.at),
        action: String(r.action),
        visitId: r.visit_id === null ? null : Number(r.visit_id),
        stationId: r.station_id as string | null,
        reason: String(r.reason),
        token: r.token as string | null,
      }));
      const meta = (
        await client.query("SELECT value FROM metadata WHERE key='seeded_at'")
      ).rows[0];
      return {
        now,
        seededAt: Number(meta.value),
        visits,
        stations,
        services,
        events,
      };
    });
  }

  async checkIn(input: CheckInInput): Promise<Visit> {
    const parsed = parseCheckIn(input);
    return this.transaction(true, async (client) => {
      if (
        typeof parsed.serviceId !== "string" ||
        !(
          await client.query("SELECT id FROM services WHERE id=$1", [
            parsed.serviceId,
          ])
        ).rows.length
      )
        throw new QueueError("Choose an available service.");
      if (
        (
          await client.query(
            "SELECT id FROM visits WHERE token=$1 AND status!='done'",
            [parsed.token],
          )
        ).rows.length
      )
        throw new QueueError("This token is already checked in.", 409);
      const now = this.clock();
      const readyAt = eligibility(
        parsed.type,
        now,
        parsed.appointmentAt,
        parsed.urgent,
      );
      const reason =
        readyAt > now
          ? "Early appointment checked in; eligibility opens 15 minutes before booking."
          : "Checked in and ready. Priority is evaluated when a station calls next.";
      const row = (
        await client.query(
          "INSERT INTO visits(token,service_id,type,checked_in_at,appointment_at,eligible_at,urgent,status,reason) VALUES($1,$2,$3,$4,$5,$6,$7,'waiting',$8) RETURNING *",
          [
            parsed.token,
            parsed.serviceId,
            parsed.type,
            now,
            parsed.appointmentAt,
            readyAt,
            Number(parsed.urgent),
            reason,
          ],
        )
      ).rows[0];
      await this.event(client, now, "checked_in", Number(row.id), null, reason);
      return visitFromRow(row);
    });
  }

  async callNext(stationId: string, version: number) {
    return this.transaction(true, async (client) => {
      const station = (
        await client.query("SELECT * FROM stations WHERE id=$1", [stationId])
      ).rows[0];
      if (!station) throw new QueueError("Station not found", 404);
      if (Number(station.version) !== version)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      if (station.paused)
        throw new QueueError(
          "Station is paused. Reopen it before calling next.",
          409,
        );
      if (
        (
          await client.query(
            "SELECT id FROM visits WHERE station_id=$1 AND status='in_service'",
            [stationId],
          )
        ).rows.length
      )
        throw new QueueError(
          "Station is busy. Complete its current visit first.",
          409,
        );
      const capabilities = (
        await client.query(
          "SELECT service_id FROM station_capabilities WHERE station_id=$1",
          [stationId],
        )
      ).rows.map((r) => String(r.service_id));
      const candidates = (
        await client.query(
          "SELECT * FROM visits WHERE status='waiting' AND service_id IN (SELECT service_id FROM station_capabilities WHERE station_id=$1)",
          [stationId],
        )
      ).rows.map(visitFromRow);
      const now = this.clock(),
        selected = selectNext(candidates, capabilities, now);
      if (!selected) {
        const reason = candidates.length
          ? "Matching patients have arrived early; none is eligible yet."
          : "No waiting patient needs a service this station supports.";
        await this.event(client, now, "no_match", null, stationId, reason);
        return { visit: null, reason };
      }
      const reason = selectionReason(selected, now);
      const updated = await client.query(
        "UPDATE visits SET status='in_service',station_id=$1,started_at=$2,reason=$3 WHERE id=$4 AND status='waiting' RETURNING *",
        [stationId, now, reason, selected.id],
      );
      if (updated.rowCount !== 1)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      await client.query("UPDATE stations SET version=version+1 WHERE id=$1", [
        stationId,
      ]);
      await this.event(
        client,
        now,
        "called_next",
        selected.id,
        stationId,
        reason,
      );
      return { visit: visitFromRow(updated.rows[0]), reason };
    });
  }

  async setPaused(stationId: string, paused: boolean, version: number) {
    return this.transaction(true, async (client) => {
      const station = (
        await client.query("SELECT * FROM stations WHERE id=$1", [stationId])
      ).rows[0];
      if (!station) throw new QueueError("Station not found", 404);
      if (Number(station.version) !== version)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      await client.query(
        "UPDATE stations SET paused=$1,version=version+1 WHERE id=$2",
        [Number(paused), stationId],
      );
      const reason = paused
        ? "Paused by reception. An active visit can finish; no new visit can start."
        : "Reopened by reception. Compatible ready patients can be called.";
      await this.event(
        client,
        this.clock(),
        paused ? "station_paused" : "station_reopened",
        null,
        stationId,
        reason,
      );
      return { reason };
    });
  }

  async complete(id: number) {
    return this.transaction(true, async (client) => {
      const row = (await client.query("SELECT * FROM visits WHERE id=$1", [id]))
        .rows[0];
      if (!row) throw new QueueError("Visit not found", 404);
      const visit = visitFromRow(row);
      if (visit.status !== "in_service")
        throw new QueueError(
          "Queue changed; this visit is no longer in service.",
          409,
        );
      const now = this.clock();
      const updated = await client.query(
        "UPDATE visits SET status='done',completed_at=$1 WHERE id=$2 AND status='in_service' RETURNING *",
        [now, id],
      );
      if (updated.rowCount !== 1)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      await client.query("UPDATE stations SET version=version+1 WHERE id=$1", [
        visit.stationId,
      ]);
      const reason =
        "Visit completed. Station released; its open or paused setting is preserved.";
      await this.event(client, now, "completed", id, visit.stationId, reason);
      return { visit: visitFromRow(updated.rows[0]), reason };
    });
  }

  async health() {
    const client = await this.pool.connect();
    try {
      await client.query("SELECT 1");
    } finally {
      client.release();
    }
  }
  async close() {
    await this.pool.end();
  }
}
