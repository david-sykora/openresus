import { afterEach, describe, expect, it } from "vitest";

import { DEVICE_ACTION_LIMITS, DeviceActionSchema, EventLogEntrySchema } from "@openresus/protocol";
import type {
  CreateSessionResponse,
  DeviceAction,
  DeviceActionLimits,
  EventLogEntry,
} from "@openresus/protocol";

import { actionLimitViolation, entryLimitViolation } from "./device-action-limits.js";
import { FIRST_CLIENT_ID, SECOND_CLIENT_ID, startGatewayServer } from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

interface Room {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly b8: TestClient;
  readonly l15: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-b8"]);
  const b8 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-b8");
  const l15 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-l15");
  return { harness, session, b8, l15 };
}

function loggedTypes(room: Room): readonly string[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId).map((e) => e.type);
}

/** The actions a MonitorB8 may send (PR-02), as a device sends them. */
const SENT_BY_B8: readonly Record<string, unknown>[] = [
  { type: "powerChanged", on: true, at: 1000 },
  { type: "nibpMeasured", systolic: 118, diastolic: 76, mean: 90, at: 2000 },
  { type: "nibpFailed", kind: "weakPulse", at: 3000 },
  {
    type: "twelveLeadAcquired",
    reportId: "423e4567-e89b-42d3-a456-426614174003",
    at: 4000,
    windowStartMs: 1000,
    ageYears: 54,
    ageDefaulted: false,
    sex: "female",
    sexDefaulted: false,
  },
];

/** The therapy actions of the protocol that a MonitorB8 never sends (PR-02, ADR 0023 decision 5). */
const REFUSED_FROM_B8: readonly Record<string, unknown>[] = [
  { type: "defibrillate", energyJ: 200, synchronized: false, shockNumber: 1, at: 1000 },
  {
    type: "pacingChanged",
    on: true,
    rateBpm: 70,
    currentMa: 80,
    mode: "demand",
    paused: false,
    at: 1000,
  },
  { type: "syncChanged", on: true, at: 1000 },
  { type: "analysisStarted", at: 1000 },
  { type: "analysisDecided", decision: "shock", at: 1000 },
  { type: "cprMetronome", on: true, ratio: "30:2", at: 1000 },
  { type: "eventMarked", eventKey: "oxygen", at: 1000 },
  { type: "reportTransmitted", reportKind: "twelveLead", site: "Site 1", at: 1000 },
];

/** An entry of the event log that a device sends with `device:event`. */
function entryOf(action: Record<string, unknown>): Record<string, unknown> {
  const { type, ...payload } = action;
  return { seq: 0, sessionTimeMs: 0, source: "device", type, payload };
}

describe("the actions a MonitorB8 sends (PR-02)", () => {
  it.each(SENT_BY_B8)(
    "PR-02 accepts the action %j from a MonitorB8 and logs it",
    async (action) => {
      const room = await setup();

      expect(await room.b8.request("device:action", action)).toEqual({ ok: true });

      expect(loggedTypes(room)).toContain(action["type"]);
    },
  );

  it.each(REFUSED_FROM_B8)(
    "PR-02 refuses the action %j from a MonitorB8 with unauthorized and logs nothing",
    async (action) => {
      const room = await setup();

      expect(await room.b8.request("device:action", action)).toMatchObject({
        ok: false,
        error: "unauthorized",
      });

      expect(loggedTypes(room)).not.toContain(action["type"]);
    },
  );

  it.each(REFUSED_FROM_B8)(
    "PR-02 refuses the action %j from a MonitorB8 as a device:event entry too",
    async (action) => {
      const room = await setup();

      expect(await room.b8.request("device:event", entryOf(action))).toMatchObject({
        ok: false,
        error: "unauthorized",
      });

      expect(loggedTypes(room)).not.toContain(action["type"]);
    },
  );

  it.each(SENT_BY_B8)(
    "PR-02 accepts the action %j from a MonitorB8 as a device:event entry too",
    async (action) => {
      const room = await setup();

      expect(await room.b8.request("device:event", entryOf(action))).toEqual({ ok: true });
    },
  );

  it("PR-02 still accepts a therapy action from a MonitorL15 of the same session", async () => {
    const room = await setup();

    expect(await room.l15.request("device:action", REFUSED_FROM_B8[0])).toEqual({ ok: true });
  });

  it("PR-02 tells an instructor the actions the MonitorB8 sent, as device entries", async () => {
    const room = await setup();
    const instructor = await room.harness.joinInstructor(room.session);

    await room.b8.request("device:action", SENT_BY_B8[0]);

    const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
    expect(logged).toMatchObject({ source: "device", type: "powerChanged" });
  });
});

/** A limits object whose ranges are all `null`: a model without pacing and without a shock. */
const NO_RANGES: DeviceActionLimits = {
  pacingRateBpm: null,
  pacingCurrentMa: null,
  shockEnergiesJ: null,
};

describe("the action limits of a model without ranges (PR-04)", () => {
  const pacing = DeviceActionSchema.parse({
    type: "pacingChanged",
    on: true,
    rateBpm: 300,
    currentMa: 200,
    mode: "demand",
    paused: false,
    at: 1,
  });
  const shock = DeviceActionSchema.parse({
    type: "defibrillate",
    energyJ: 245,
    synchronized: false,
    shockNumber: 1,
    at: 1,
  });

  it("PR-04 MonitorB8 has no range at all in the protocol table", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-b8"]).toEqual(NO_RANGES);
  });

  it("PR-04 skips a null range: the check finds nothing to refuse for an action of such a model", () => {
    expect(actionLimitViolation("monitor-b8", pacing)).toBeUndefined();
    expect(actionLimitViolation("monitor-b8", shock)).toBeUndefined();
    expect(entryLimitViolation("monitor-b8", entryOfAction(pacing))).toBeUndefined();
    expect(entryLimitViolation("monitor-b8", entryOfAction(shock))).toBeUndefined();
  });

  it("PR-04 still checks the ranges of the models that have them", () => {
    expect(actionLimitViolation("monitor-c3", pacing)).toMatch(/current/u);
    expect(actionLimitViolation("monitor-l15", shock)).toMatch(/energy/u);
  });
});

/** The log entry a device would send for a validated action. */
function entryOfAction(action: DeviceAction): EventLogEntry {
  const { type, ...payload } = action;
  return EventLogEntrySchema.parse({ seq: 0, sessionTimeMs: 0, source: "device", type, payload });
}
