export type VisitType = "walk_in" | "appointment";
export type VisitStatus = "waiting" | "in_service" | "done";
export interface Visit {
  id: number;
  token: string;
  serviceId: string;
  type: VisitType;
  checkedInAt: number;
  appointmentAt: number | null;
  eligibleAt: number;
  urgent: boolean;
  status: VisitStatus;
  stationId: string | null;
  startedAt: number | null;
  completedAt: number | null;
  reason: string;
}
export interface Station {
  id: string;
  name: string;
  description: string;
  paused: boolean;
  version: number;
  capabilities: string[];
  activeVisit: Visit | null;
}
export interface Service {
  id: string;
  name: string;
  durationMinutes: number;
}
export interface QueueEvent {
  id: number;
  at: number;
  action: string;
  visitId: number | null;
  stationId: string | null;
  reason: string;
  token: string | null;
}
export interface Snapshot {
  now: number;
  seededAt: number;
  visits: Visit[];
  stations: Station[];
  services: Service[];
  events: QueueEvent[];
}
export interface CheckInInput {
  token: string;
  serviceId: string;
  type: VisitType;
  appointmentAt?: string;
  urgent?: boolean;
}
