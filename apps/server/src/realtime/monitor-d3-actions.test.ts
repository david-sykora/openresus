import { afterEach, describe, expect, it } from "vitest";

import { DEVICE_ACTION_LIMITS, DeviceActionSchema, EventLogEntrySchema } from "@openresus/protocol";
import type { CreateSessionResponse, DeviceAction, EventLogEntry } from "@openresus/protocol";

import { actionLimitViolation, entryLimitViolation } from "./device-action-limits.js";
import { THIRD_CLIENT_ID } from "./device-command-fixtures.test-support.js";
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
  readonly d3: TestClient;
  readonly l15: TestClient;
  readonly c3: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-c3", "monitor-d3"]);
  const d3 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-d3");
  const l15 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-l15");
  const c3 = await harness.joinDevice(session, THIRD_CLIENT_ID, "monitor-c3");
  return { harness, session, d3, l15, c3 };
}

function loggedTypes(room: Room): readonly string[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId).map((e) => e.type);
}

function shock(energyJ: number, at = 2000): Record<string, unknown> {
  return { type: "defibrillate", energyJ, synchronized: false, shockNumber: 1, at };
}

function pacing(fields: Record<string, unknown>, at = 1000): Record<string, unknown> {
  return {
    type: "pacingChanged",
    on: true,
    rateBpm: 70,
    currentMa: 30,
    mode: "demand",
    paused: false,
    at,
    ...fields,
  };
}

/** The ten actions a MonitorD3 may send (PR-02), as a device sends them. */
const SENT_BY_D3: readonly Record<string, unknown>[] = [
  shock(1),
  pacing({ paused: true, pauseKind: "quarterRate" }),
  { type: "syncChanged", on: true, at: 1000 },
  { type: "analysisStarted", at: 1000 },
  { type: "analysisDecided", decision: "shock", at: 1000 },
  { type: "nibpMeasured", systolic: 118, diastolic: 76, mean: 90, at: 2000 },
  { type: "nibpFailed", kind: "weakPulse", at: 3000 },
  { type: "eventMarked", eventKey: "adrenalin", at: 1000 },
  { type: "cprMetronome", on: true, ratio: "30:2", patient: "adult", at: 1000 },
  { type: "powerChanged", on: true, at: 1000 },
];

/** The actions of the protocol that a MonitorD3 never sends: it has no 12-lead and no report (MD-2, MD-24). */
const REFUSED_FROM_D3: readonly Record<string, unknown>[] = [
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
  { type: "reportTransmitted", reportKind: "twelveLead", site: "Site 1", at: 1000 },
];

/** An entry of the event log that a device sends with `device:event`. */
function entryOf(action: Record<string, unknown>): Record<string, unknown> {
  const { type, ...payload } = action;
  return { seq: 0, sessionTimeMs: 0, source: "device", type, payload };
}

describe("the actions a MonitorD3 sends (PR-02)", () => {
  it.each(SENT_BY_D3)(
    "PR-02 accepts the action %j from a MonitorD3 and logs it",
    async (action) => {
      const room = await setup();

      expect(await room.d3.request("device:action", action)).toEqual({ ok: true });

      expect(loggedTypes(room)).toContain(action["type"]);
    },
  );

  it.each(SENT_BY_D3)(
    "PR-02 accepts the action %j from a MonitorD3 as a device:event entry too",
    async (action) => {
      const room = await setup();

      expect(await room.d3.request("device:event", entryOf(action))).toEqual({ ok: true });
    },
  );

  it.each(REFUSED_FROM_D3)(
    "PR-02 refuses the action %j from a MonitorD3 with unauthorized and logs nothing",
    async (action) => {
      const room = await setup();

      expect(await room.d3.request("device:action", action)).toMatchObject({
        ok: false,
        error: "unauthorized",
      });

      expect(loggedTypes(room)).not.toContain(action["type"]);
    },
  );

  it.each(REFUSED_FROM_D3)(
    "PR-02 refuses the action %j from a MonitorD3 as a device:event entry too",
    async (action) => {
      const room = await setup();

      expect(await room.d3.request("device:event", entryOf(action))).toMatchObject({
        ok: false,
        error: "unauthorized",
      });

      expect(loggedTypes(room)).not.toContain(action["type"]);
    },
  );

  it("PR-02 still accepts the twelveLeadAcquired action from a MonitorL15 of the same session", async () => {
    const room = await setup();

    expect(await room.l15.request("device:action", REFUSED_FROM_D3[0])).toEqual({ ok: true });
  });

  it("PR-02 tells an instructor the actions the MonitorD3 sent, as device entries", async () => {
    const room = await setup();
    const instructor = await room.harness.joinInstructor(room.session);

    await room.d3.request("device:action", { type: "eventMarked", eventKey: "generic", at: 5 });

    const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
    expect(logged).toMatchObject({ source: "device", type: "eventMarked" });
  });
});

/** A validated `pacingChanged` with the given rate. */
function pacingAction(rateBpm: number): DeviceAction {
  return DeviceActionSchema.parse(pacing({ rateBpm }));
}

describe("the action limits of MonitorD3 (PR-04)", () => {
  it.each([1, 2, 10, 15, 100, 360])(
    "PR-04 accepts a shock of %s J from a MonitorD3",
    async (energyJ) => {
      const room = await setup();

      expect(await room.d3.request("device:action", shock(energyJ))).toEqual({ ok: true });
    },
  );

  it.each([11, 16, 355, 0, 361])(
    "PR-04 refuses a shock of %s J from a MonitorD3 with invalidPayload and logs nothing",
    async (energyJ) => {
      const room = await setup();

      expect(await room.d3.request("device:action", shock(energyJ))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
      expect(loggedTypes(room)).not.toContain("defibrillate");
    },
  );

  it("PR-04 refuses a shock of 11 J as a device:event entry too", async () => {
    const room = await setup();

    expect(await room.d3.request("device:event", entryOf(shock(11)))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });

  it.each([1, 15, 360])(
    "PR-04 accepts a shock of %s J from a MonitorD3 as an entry",
    async (energyJ) => {
      const room = await setup();

      expect(await room.d3.request("device:event", entryOf(shock(energyJ)))).toEqual({ ok: true });
    },
  );

  it("PR-04 MonitorL15 and MonitorC3 still refuse 1 J, each by its own list", async () => {
    const room = await setup();

    for (const device of [room.l15, room.c3]) {
      expect(await device.request("device:action", shock(1))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    expect(loggedTypes(room)).not.toContain("defibrillate");
  });

  it.each([30, 100, 210])(
    "PR-04 accepts the pacing rate %s ppm from a MonitorD3",
    async (rateBpm) => {
      const room = await setup();

      expect(await room.d3.request("device:action", pacing({ rateBpm }))).toEqual({ ok: true });
    },
  );

  it.each([29, 211, 300])(
    "PR-04 refuses the pacing rate %s ppm from a MonitorD3 with invalidPayload",
    async (rateBpm) => {
      const room = await setup();

      expect(await room.d3.request("device:action", pacing({ rateBpm }))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
      expect(loggedTypes(room)).not.toContain("pacingChanged");
    },
  );

  it.each([0, 100, 200])(
    "PR-04 accepts the pacing current %s mA from a MonitorD3",
    async (currentMa) => {
      const room = await setup();

      expect(await room.d3.request("device:action", pacing({ currentMa }))).toEqual({ ok: true });
    },
  );

  it("PR-04 refuses the pacing rate 29 and 211 ppm as device:event entries too", async () => {
    const room = await setup();

    for (const rateBpm of [29, 211]) {
      expect(await room.d3.request("device:event", entryOf(pacing({ rateBpm })))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    for (const rateBpm of [30, 210]) {
      expect(await room.d3.request("device:event", entryOf(pacing({ rateBpm })))).toEqual({
        ok: true,
      });
    }
  });

  it("PR-04 the limit check names the model: 1 J passes for monitor-d3 only", () => {
    const entry = (energyJ: number): EventLogEntry =>
      EventLogEntrySchema.parse(entryOf(shock(energyJ)));

    expect(entryLimitViolation("monitor-d3", entry(1))).toBeUndefined();
    expect(entryLimitViolation("monitor-d3", entry(11))).toMatch(/energy/u);
    expect(entryLimitViolation("monitor-l15", entry(1))).toMatch(/energy/u);
    expect(entryLimitViolation("monitor-c3", entry(1))).toMatch(/energy/u);
    expect(actionLimitViolation("monitor-d3", pacingAction(211))).toMatch(/rate/u);
    expect(actionLimitViolation("monitor-d3", pacingAction(210))).toBeUndefined();
  });

  it("PR-04 the table gives MonitorD3 a range and an energy list, like every model with therapy", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-d3"].pacingRateBpm).toEqual({ min: 30, max: 210 });
    expect(DEVICE_ACTION_LIMITS["monitor-d3"].shockEnergiesJ).toHaveLength(21);
  });
});
