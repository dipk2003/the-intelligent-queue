import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { eligibility, MINUTE, selectNext, selectionReason } from "./queue";
import type {
  CheckInInput,
  QueueEvent,
  Service,
  Snapshot,
  Station,
  Visit,
} from "./types";

export class QueueError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
type Row = Record<string, string | number | null>;
function mapVisit(r: Row): Visit {
  return {
    id: Number(r.id),
    token: String(r.token),
    serviceId: String(r.service_id),
    type: r.type as Visit["type"],
    checkedInAt: Number(r.checked_in_at),
    appointmentAt: r.appointment_at === null ? null : Number(r.appointment_at),
    eligibleAt: Number(r.eligible_at),
    urgent: !!r.urgent,
    status: r.status as Visit["status"],
    stationId: r.station_id as string | null,
    startedAt: r.started_at === null ? null : Number(r.started_at),
    completedAt: r.completed_at === null ? null : Number(r.completed_at),
    reason: String(r.reason),
  };
}

export class QueueStore {
  db: DatabaseSync;
  constructor(
    path = process.env.DATABASE_PATH || "./data/queue.db",
    private clock = Date.now,
  ) {
    if (path !== ":memory:")
      mkdirSync(dirname(resolve(/* turbopackIgnore: true */ path)), {
        recursive: true,
      });
    this.db = new DatabaseSync(path);
    this.db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;",
    );
    this.db.exec(readFileSync(resolve("migrations/001_initial.sql"), "utf8"));
  }
  close() {
    this.db.close();
  }
  private transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  private event(
    at: number,
    action: string,
    visitId: number | null,
    stationId: string | null,
    reason: string,
  ) {
    this.db
      .prepare(
        "INSERT INTO queue_events(at,action,visit_id,station_id,reason) VALUES(?,?,?,?,?)",
      )
      .run(at, action, visitId, stationId, reason);
  }
  private visit(id: number) {
    const row = this.db.prepare("SELECT * FROM visits WHERE id=?").get(id) as
      Row | undefined;
    if (!row) throw new QueueError("Visit not found", 404);
    return mapVisit(row);
  }
  seed() {
    this.transaction(() => {
      if (
        this.db
          .prepare("SELECT value FROM metadata WHERE key='seeded_at'")
          .get()
      )
        return;
      const now = this.clock();
      const service = this.db.prepare("INSERT INTO services VALUES(?,?,?)");
      for (const row of [
        ["blood", "Blood collection", 10],
        ["ecg", "ECG", 15],
        ["consult", "Consultation", 20],
      ] as const)
        service.run(...row);
      const station = this.db.prepare(
        "INSERT INTO stations(id,name,description,paused) VALUES(?,?,?,?)",
      );
      station.run("s1", "Station 01", "Collection & diagnostics", 0);
      station.run("s2", "Station 02", "Blood collection", 0);
      station.run("s3", "Station 03", "Doctor consultation", 1);
      for (const [s, v] of [
        ["s1", "blood"],
        ["s1", "ecg"],
        ["s2", "blood"],
        ["s3", "consult"],
      ])
        this.db
          .prepare("INSERT INTO station_capabilities VALUES(?,?)")
          .run(s, v);
      const add = (
        token: string,
        serviceId: string,
        type: string,
        ago: number,
        booking: number | null,
        urgent = false,
      ) => {
        const arrival = now - ago * MINUTE;
        const appointment = booking === null ? null : now + booking * MINUTE;
        this.db
          .prepare(
            "INSERT INTO visits(token,service_id,type,checked_in_at,appointment_at,eligible_at,urgent,status) VALUES(?,?,?,?,?,?,?,'waiting')",
          )
          .run(
            token,
            serviceId,
            type,
            arrival,
            appointment,
            eligibility(type, arrival, appointment, urgent),
            Number(urgent),
          );
      };
      add("IQ-104", "ecg", "walk_in", 8, null, true);
      add("IQ-101", "blood", "walk_in", 72, null);
      add("IQ-102", "blood", "appointment", 12, 2);
      add("IQ-103", "ecg", "appointment", 35, 50);
      add("IQ-105", "consult", "walk_in", 24, null);
      add("IQ-106", "blood", "appointment", 10, -30);
      add("IQ-107", "blood", "walk_in", 18, null);
      add("IQ-108", "blood", "walk_in", 16, null);
      this.db
        .prepare(
          "UPDATE visits SET status='in_service',station_id='s2',started_at=?,reason='Walk-in matched to blood collection before the current queue.' WHERE token='IQ-108'",
        )
        .run(now - 5 * MINUTE);
      this.db
        .prepare("INSERT INTO metadata VALUES('seeded_at',?)")
        .run(String(now));
      this.event(
        now,
        "demo_seeded",
        null,
        null,
        "Fictional morning loaded: urgent, long wait, early and late appointments, busy and paused stations.",
      );
    });
  }
  snapshot(): Snapshot {
    // A read transaction gives a consistent snapshot across tables, even across processes.
    this.db.exec("BEGIN");
    try {
      const now = this.clock();
      const visits = (
        this.db.prepare("SELECT * FROM visits ORDER BY id").all() as Row[]
      ).map(mapVisit);
      const stations: Station[] = (
        this.db.prepare("SELECT * FROM stations ORDER BY id").all() as Row[]
      ).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        description: String(r.description),
        paused: !!r.paused,
        version: Number(r.version),
        capabilities: (
          this.db
            .prepare(
              "SELECT service_id FROM station_capabilities WHERE station_id=? ORDER BY service_id",
            )
            .all(r.id) as Row[]
        ).map((c) => String(c.service_id)),
        activeVisit:
          visits.find(
            (v) => v.stationId === r.id && v.status === "in_service",
          ) || null,
      }));
      const services: Service[] = (
        this.db.prepare("SELECT * FROM services ORDER BY id").all() as Row[]
      ).map((r) => ({
        id: String(r.id),
        name: String(r.name),
        durationMinutes: Number(r.duration_minutes),
      }));
      const events = this.db
        .prepare(
          "SELECT e.*,v.token FROM queue_events e LEFT JOIN visits v ON v.id=e.visit_id ORDER BY e.id DESC LIMIT 80",
        )
        .all() as unknown as QueueEvent[];
      const mapped = events.map((e) => {
        const r = e as unknown as Row;
        return {
          id: Number(r.id),
          at: Number(r.at),
          action: String(r.action),
          visitId: r.visit_id === null ? null : Number(r.visit_id),
          stationId: r.station_id as string | null,
          reason: String(r.reason),
          token: r.token as string | null,
        };
      });
      const meta = this.db
        .prepare("SELECT value FROM metadata WHERE key='seeded_at'")
        .get() as Row | undefined;
      this.db.exec("COMMIT");
      return {
        now,
        seededAt: Number(meta?.value || now),
        visits,
        stations,
        services,
        events: mapped,
      };
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  checkIn(input: CheckInInput) {
    if (
      !input ||
      typeof input.token !== "string" ||
      !/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(input.token.trim().toUpperCase())
    )
      throw new QueueError(
        "Use a fictional token with 2–16 letters, numbers or hyphens.",
      );
    if (!["walk_in", "appointment"].includes(input.type))
      throw new QueueError("Choose walk-in or appointment.");
    if (input.urgent !== undefined && typeof input.urgent !== "boolean")
      throw new QueueError("Urgency must be a staff-entered boolean.");
    if (
      typeof input.serviceId !== "string" ||
      !this.db
        .prepare("SELECT id FROM services WHERE id=?")
        .get(input.serviceId)
    )
      throw new QueueError("Choose an available service.");
    const appointmentAt =
      input.type === "appointment" && typeof input.appointmentAt === "string"
        ? Date.parse(input.appointmentAt)
        : null;
    if (
      input.type === "appointment" &&
      (appointmentAt === null || !Number.isFinite(appointmentAt))
    )
      throw new QueueError("Enter a valid appointment date and time.");
    return this.transaction(() => {
      const now = this.clock();
      const token = input.token.trim().toUpperCase();
      if (
        this.db
          .prepare("SELECT id FROM visits WHERE token=? AND status!='done'")
          .get(token)
      )
        throw new QueueError("This token is already checked in.", 409);
      const readyAt = eligibility(
        input.type,
        now,
        appointmentAt,
        !!input.urgent,
      );
      const reason =
        readyAt > now
          ? "Early appointment checked in; eligibility opens 15 minutes before booking."
          : "Checked in and ready. Priority is evaluated when a station calls next.";
      const result = this.db
        .prepare(
          "INSERT INTO visits(token,service_id,type,checked_in_at,appointment_at,eligible_at,urgent,status,reason) VALUES(?,?,?,?,?,?,?,'waiting',?)",
        )
        .run(
          token,
          input.serviceId,
          input.type,
          now,
          appointmentAt,
          readyAt,
          Number(!!input.urgent),
          reason,
        );
      const id = Number(result.lastInsertRowid);
      this.event(now, "checked_in", id, null, reason);
      return this.visit(id);
    });
  }
  callNext(stationId: string, version: number) {
    return this.transaction(() => {
      const station = this.db
        .prepare("SELECT * FROM stations WHERE id=?")
        .get(stationId) as Row | undefined;
      if (!station) throw new QueueError("Station not found", 404);
      if (station.version !== version)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      if (station.paused)
        throw new QueueError(
          "Station is paused. Reopen it before calling next.",
          409,
        );
      if (
        this.db
          .prepare(
            "SELECT id FROM visits WHERE station_id=? AND status='in_service'",
          )
          .get(stationId)
      )
        throw new QueueError(
          "Station is busy. Complete its current visit first.",
          409,
        );
      const capabilities = (
        this.db
          .prepare(
            "SELECT service_id FROM station_capabilities WHERE station_id=?",
          )
          .all(stationId) as Row[]
      ).map((r) => String(r.service_id));
      const placeholders = capabilities.map(() => "?").join(",");
      const candidates = capabilities.length
        ? (
            this.db
              .prepare(
                `SELECT * FROM visits WHERE status='waiting' AND service_id IN (${placeholders})`,
              )
              .all(...capabilities) as Row[]
          ).map(mapVisit)
        : [];
      const now = this.clock();
      const visit = selectNext(candidates, capabilities, now);
      if (!visit) {
        const reason = candidates.length
          ? "Matching patients have arrived early; none is eligible yet."
          : "No waiting patient needs a service this station supports.";
        this.event(now, "no_match", null, stationId, reason);
        return { visit: null, reason };
      }
      const reason = selectionReason(visit, now);
      const updated = this.db
        .prepare(
          "UPDATE visits SET status='in_service',station_id=?,started_at=?,reason=? WHERE id=? AND status='waiting'",
        )
        .run(stationId, now, reason, visit.id);
      if (updated.changes !== 1)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      this.db
        .prepare("UPDATE stations SET version=version+1 WHERE id=?")
        .run(stationId);
      this.event(now, "called_next", visit.id, stationId, reason);
      return { visit: this.visit(visit.id), reason };
    });
  }
  setPaused(stationId: string, paused: boolean, version: number) {
    return this.transaction(() => {
      const row = this.db
        .prepare("SELECT * FROM stations WHERE id=?")
        .get(stationId) as Row | undefined;
      if (!row) throw new QueueError("Station not found", 404);
      if (row.version !== version)
        throw new QueueError("Queue changed; refresh and try again.", 409);
      const now = this.clock();
      this.db
        .prepare("UPDATE stations SET paused=?,version=version+1 WHERE id=?")
        .run(Number(paused), stationId);
      const reason = paused
        ? "Paused by reception. An active visit can finish; no new visit can start."
        : "Reopened by reception. Compatible ready patients can be called.";
      this.event(
        now,
        paused ? "station_paused" : "station_reopened",
        null,
        stationId,
        reason,
      );
      return { reason };
    });
  }
  complete(id: number) {
    return this.transaction(() => {
      const visit = this.visit(id);
      if (visit.status !== "in_service")
        throw new QueueError(
          "Queue changed; this visit is no longer in service.",
          409,
        );
      const now = this.clock();
      this.db
        .prepare(
          "UPDATE visits SET status='done',completed_at=? WHERE id=? AND status='in_service'",
        )
        .run(now, id);
      this.db
        .prepare("UPDATE stations SET version=version+1 WHERE id=?")
        .run(visit.stationId);
      const reason =
        "Visit completed. Station released; its open or paused setting is preserved.";
      this.event(now, "completed", id, visit.stationId, reason);
      return { visit: this.visit(id), reason };
    });
  }
}

const globalStore = globalThis as unknown as { queueStore?: QueueStore };
export function getStore() {
  if (!globalStore.queueStore) {
    globalStore.queueStore = new QueueStore();
    globalStore.queueStore.seed();
  }
  return globalStore.queueStore;
}
