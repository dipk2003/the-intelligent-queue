import { QueueError } from "./queue-error";
import type { CheckInInput } from "./types";

export function parseCheckIn(input: CheckInInput) {
  if (
    !input ||
    typeof input.token !== "string" ||
    !/^[A-Z0-9][A-Z0-9-]{1,15}$/.test(input.token.trim().toUpperCase())
  ) {
    throw new QueueError(
      "Use a fictional token with 2–16 letters, numbers or hyphens.",
    );
  }
  if (!["walk_in", "appointment"].includes(input.type))
    throw new QueueError("Choose walk-in or appointment.");
  if (input.urgent !== undefined && typeof input.urgent !== "boolean")
    throw new QueueError("Urgency must be a staff-entered boolean.");
  const appointmentAt =
    input.type === "appointment" && typeof input.appointmentAt === "string"
      ? Date.parse(input.appointmentAt)
      : null;
  if (
    input.type === "appointment" &&
    (appointmentAt === null || !Number.isFinite(appointmentAt))
  )
    throw new QueueError("Enter a valid appointment date and time.");
  return {
    token: input.token.trim().toUpperCase(),
    serviceId: input.serviceId,
    type: input.type,
    urgent: !!input.urgent,
    appointmentAt,
  };
}
