import type { Visit } from "./types";

export function visitFromRow(r: Record<string, unknown>): Visit {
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
