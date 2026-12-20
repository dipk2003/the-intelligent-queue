import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compare,
  eligibility,
  lane,
  MINUTE,
  selectNext,
  waitingReason,
} from "../lib/queue";
import type { Visit } from "../lib/types";
const NOW = Date.parse("2026-12-20T04:00:00Z");
function visit(overrides: Partial<Visit> = {}): Visit {
  return {
    id: 1,
    token: "TEST-01",
    serviceId: "blood",
    type: "walk_in",
    checkedInAt: NOW - 10 * MINUTE,
    appointmentAt: null,
    eligibleAt: NOW - 10 * MINUTE,
    urgent: false,
    status: "waiting",
    stationId: null,
    startedAt: null,
    completedAt: null,
    reason: "",
    ...overrides,
  };
}
test("10:00 booking checked in at 08:15 is still ineligible at 09:30", () => {
  const checkin = NOW - 75 * MINUTE,
    booking = NOW + 30 * MINUTE;
  const eligibleAt = eligibility("appointment", checkin, booking, false);
  assert.equal(eligibleAt, NOW + 15 * MINUTE);
  assert.equal(
    selectNext(
      [
        visit({
          type: "appointment",
          checkedInAt: checkin,
          appointmentAt: booking,
          eligibleAt,
        }),
      ],
      ["blood"],
      NOW,
    ),
    null,
  );
});
test("early arrivals do not age before eligibility", () => {
  const v = visit({
    type: "appointment",
    checkedInAt: NOW - 100 * MINUTE,
    appointmentAt: NOW + 10 * MINUTE,
    eligibleAt: NOW - 5 * MINUTE,
  });
  assert.equal(lane(v, NOW), 2);
});
test("staff urgency opens an early booking at actual check-in", () => {
  assert.equal(eligibility("appointment", NOW, NOW + 60 * MINUTE, true), NOW);
});
test("late appointments join normal lane, including just over 15 minutes", () => {
  assert.equal(
    lane(
      visit({
        type: "appointment",
        checkedInAt: NOW,
        appointmentAt: NOW - 15 * MINUTE - 1,
        eligibleAt: NOW,
      }),
      NOW,
    ),
    3,
  );
});
test("exactly 15 minutes late retains appointment lane", () => {
  assert.equal(
    lane(
      visit({
        type: "appointment",
        checkedInAt: NOW,
        appointmentAt: NOW - 15 * MINUTE,
        eligibleAt: NOW,
      }),
      NOW,
    ),
    2,
  );
});
test("matching urgency wins over long wait", () => {
  const aged = visit({ id: 1, eligibleAt: NOW - 70 * MINUTE });
  const urgent = visit({ id: 2, urgent: true });
  assert.equal(selectNext([aged, urgent], ["blood"], NOW)?.id, 2);
});
test("incompatible urgency cannot jump onto a station", () => {
  assert.equal(
    selectNext(
      [visit({ id: 1, urgent: true, serviceId: "ecg" }), visit({ id: 2 })],
      ["blood"],
      NOW,
    )?.id,
    2,
  );
});
test("70 minute walk-in beats newly eligible punctual appointment", () => {
  assert.equal(
    selectNext(
      [
        visit({
          id: 2,
          type: "appointment",
          appointmentAt: NOW,
          eligibleAt: NOW,
        }),
        visit({ id: 1, eligibleAt: NOW - 70 * MINUTE }),
      ],
      ["blood"],
      NOW,
    )?.id,
    1,
  );
});
test("long-wait lane opens exactly at 60 minutes", () => {
  assert.equal(lane(visit({ eligibleAt: NOW - 60 * MINUTE }), NOW), 1);
  assert.equal(lane(visit({ eligibleAt: NOW - 60 * MINUTE + 1 }), NOW), 3);
});
test("ties use eligible time, then stable numeric visit ID", () => {
  const a = visit({ id: 10 }),
    b = visit({ id: 2 });
  assert.equal(selectNext([a, b], ["blood"], NOW)?.id, 2);
  assert.equal(selectNext([b, a], ["blood"], NOW)?.id, 2);
  assert.ok(
    compare(visit({ id: 3, eligibleAt: NOW - 20 * MINUTE }), b, NOW) < 0,
  );
});
test("nonwaiting visits and future check-ins are never selected", () => {
  assert.equal(
    selectNext(
      [
        visit({ status: "done" }),
        visit({ id: 2, status: "in_service" }),
        visit({ id: 3, eligibleAt: NOW + 1 }),
      ],
      ["blood"],
      NOW,
    ),
    null,
  );
});
test("empty queue and incompatible services yield no assignment", () => {
  assert.equal(selectNext([], ["blood"], NOW), null);
  assert.equal(selectNext([visit()], [], NOW), null);
});
test("decision uses the current server time as a patient ages", () => {
  const v = visit({ eligibleAt: NOW - 59 * MINUTE });
  assert.equal(lane(v, NOW), 3);
  assert.equal(lane(v, NOW + MINUTE), 1);
});
test("waiting reasons distinguish early, paused, busy and unsupported", () => {
  assert.match(
    waitingReason(visit({ eligibleAt: NOW + MINUTE }), [], NOW),
    /Early/,
  );
  assert.match(waitingReason(visit(), [], NOW), /No station/);
  assert.match(
    waitingReason(
      visit(),
      [{ capabilities: ["blood"], paused: true, activeVisit: null }],
      NOW,
    ),
    /paused/,
  );
  assert.match(
    waitingReason(
      visit(),
      [{ capabilities: ["blood"], paused: false, activeVisit: visit() }],
      NOW,
    ),
    /finish/,
  );
});
