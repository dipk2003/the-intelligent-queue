import type { Visit } from "./types";

export const MINUTE = 60_000;
export const LANES = [
  "Staff-marked urgent",
  "Long wait",
  "Appointment",
  "Walk-in / late",
] as const;

export function eligibility(
  type: string,
  checkedInAt: number,
  appointmentAt: number | null,
  urgent: boolean,
) {
  if (urgent || type === "walk_in" || appointmentAt === null)
    return checkedInAt;
  return Math.max(checkedInAt, appointmentAt - 15 * MINUTE);
}

export function isPunctual(visit: Visit) {
  return (
    visit.type === "appointment" &&
    visit.appointmentAt !== null &&
    visit.checkedInAt <= visit.appointmentAt + 15 * MINUTE
  );
}

export function lane(visit: Visit, now: number): number {
  if (visit.urgent) return 0;
  if (now - visit.eligibleAt >= 60 * MINUTE) return 1;
  return isPunctual(visit) ? 2 : 3;
}

export function compare(a: Visit, b: Visit, now: number) {
  return (
    lane(a, now) - lane(b, now) || a.eligibleAt - b.eligibleAt || a.id - b.id
  );
}

// One pass: O(N) time, O(1) auxiliary selection memory. Database row loading is O(N).
export function selectNext(
  visits: Iterable<Visit>,
  capabilities: readonly string[],
  now: number,
): Visit | null {
  let best: Visit | null = null;
  for (const visit of visits) {
    if (
      visit.status !== "waiting" ||
      visit.eligibleAt > now ||
      !capabilities.includes(visit.serviceId)
    )
      continue;
    if (!best || compare(visit, best, now) < 0) best = visit;
  }
  return best;
}

export function selectionReason(visit: Visit, now: number) {
  const age = Math.max(0, Math.floor((now - visit.eligibleAt) / MINUTE));
  const reasons = [
    "Staff-marked urgency takes priority",
    `Waiting ${age} eligible minutes; long-wait protection applies`,
    "Punctual appointment is within its eligibility window",
    visit.type === "appointment"
      ? "Late appointment joins the normal arrival lane"
      : "Next walk-in in arrival order",
  ];
  return `${reasons[lane(visit, now)]}. Matched to a compatible, available station. Ties use eligible time, then visit ID.`;
}

export function waitingReason(
  visit: Visit,
  stations: {
    paused: boolean;
    capabilities: string[];
    activeVisit: Visit | null;
  }[],
  now: number,
) {
  if (visit.eligibleAt > now)
    return "Early arrival · eligible 15 minutes before the appointment";
  const matching = stations.filter((s) =>
    s.capabilities.includes(visit.serviceId),
  );
  if (!matching.length) return "No station supports this service";
  if (matching.every((s) => s.paused)) return "Matching stations are paused";
  if (matching.filter((s) => !s.paused).every((s) => s.activeVisit))
    return "Waiting for a compatible station to finish";
  return `${LANES[lane(visit, now)]} · ready for a compatible station`;
}
