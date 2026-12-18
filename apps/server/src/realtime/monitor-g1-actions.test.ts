import { afterEach, describe, expect, it } from "vitest";

import {
  DEVICE_ACTION_LIMITS,
  DeviceActionSchema,
  DeviceStatusEnvelopeSchema,
  EventLogEntrySchema,
} from "@openresus/protocol";
import type { CreateSessionResponse, DeviceAction, EventLogEntry } from "@openresus/protocol";

import { actionLimitViolation, entryLimitViolation } from "./device-action-limits.js";
import { THIRD_CLIENT_ID } from "./device-command-fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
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
  readonly g1: TestClient;
  readonly g1Id: string;
  readonly l15: TestClient;
  readonly b8: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-b8", "monitor-g1"]);
  const g1 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-g1");
  const l15 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-l15");
  const b8 = await harness.joinDevice(session, THIRD_CLIENT_ID, "monitor-b8");
  return {
    harness,
    session,
    g1,
    g1Id: deriveDeviceInstanceId(session.sessionId, FIRST_CLIENT_ID, "monitor-g1"),
    l15,
    b8,
  };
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
    currentMa: 60,
    mode: "demand",
    paused: false,
    at,
    ...fields,
  };
}

/** The six actions a MonitorG1 may send (G1-PLT-010), as a device sends them. */
const SENT_BY_G1: readonly Record<string, unknown>[] = [
  shock(200),
  { ...shock(100), synchronized: true },
  pacing({}),
  { type: "syncChanged", on: true, at: 1000 },
  { type: "nibpMeasured", systolic: 118, diastolic: 76, mean: 90, at: 2000 },
  { type: "nibpFailed", kind: "weakPulse", at: 3000 },
  { type: "powerChanged", on: true, at: 1000 },
];

/** The actions of the protocol that a MonitorG1 never sends (G1-PLT-010). */
const REFUSED_FROM_G1: readonly Record<string, unknown>[] = [
  { type: "analysisStarted", at: 1000 },
  { type: "analysisDecided", decision: "shock", at: 1000 },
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
  { type: "eventMarked", eventKey: "adrenalin", at: 1000 },
  { type: "cprMetronome", on: true, ratio: "30:2", patient: "adult", at: 1000 },
];

/** An entry of the event log that a device sends with `device:event`. */
function entryOf(action: Record<string, unknown>): Record<string, unknown> {
  const { type, ...payload } = action;
  return { seq: 0, sessionTimeMs: 0, source: "device", type, payload };
}

const G1_PACER = { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false };

/** The status a MonitorG1 reports at the start (G1-PLT-030, G1-PLT-031). */
const G1_STATUS = {
  powered: true,
  setupProfileId: "factory",
  selectedEnergyJ: 200,
  shockCount: 0,
  sync: { on: false },
  pacer: G1_PACER,
  nibp: { measuring: false },
};

describe("a MonitorG1 joins and reports its status (G1-PLT-030)", () => {
  it("a MonitorG1 joins a session that allows it and is listed as monitor-g1", async () => {
    const room = await setup();
    const instructor = await room.harness.joinInstructor(room.session);
    await instructor.roundTrip();

    const state = instructor.payloads("session:state").at(-1);
    expect(JSON.stringify(state)).toContain('"deviceId":"monitor-g1"');
  });

  it("refuses a MonitorG1 in a session that does not allow it, with unauthorized", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession(["monitor-l15"]);

    await expect(harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-g1")).rejects.toThrow(
      "unauthorized",
    );
  });

  it("G1-PLT-030 relays the status of a MonitorG1 to the instructors and gives it to a late one", async () => {
    const room = await setup();
    const instructor = await room.harness.joinInstructor(room.session);
    const envelope = {
      deviceInstanceId: room.g1Id,
      deviceId: "monitor-g1",
      status: G1_STATUS,
    };

    expect(await room.g1.request("device:status", envelope)).toEqual({ ok: true });

    expect(DeviceStatusEnvelopeSchema.parse(await instructor.next("device:status"))).toEqual(
      envelope,
    );
    const late = await room.harness.joinInstructor(room.session);
    await late.waitForCount("device:status", 1);
    expect(late.payloads("device:status")).toEqual([envelope]);
  });

  it.each([
    ["a pacing rate of 190 ppm", { pacer: { ...G1_PACER, rateBpm: 190 } }],
    ["a pacing rate of 20 ppm", { pacer: { ...G1_PACER, rateBpm: 20 } }],
    ["a selected energy of 10 J", { selectedEnergyJ: 10 }],
    ["a battery field", { batteries: { slot1: 50 } }],
    ["a mains field", { mains: true }],
    ["a NIBP interval", { nibp: { measuring: false, intervalMin: 5 } }],
  ])("G1-PLT-030 refuses a status with %s with invalidPayload", async (_label, extra) => {
    const room = await setup();
    const instructor = await room.harness.joinInstructor(room.session);

    expect(
      await room.g1.request("device:status", {
        deviceInstanceId: room.g1Id,
        deviceId: "monitor-g1",
        status: { ...G1_STATUS, ...extra },
      }),
    ).toMatchObject({ ok: false, error: "invalidPayload" });

    await instructor.roundTrip();
    expect(instructor.payloads("device:status")).toEqual([]);
  });

  it("G1-PLT-030 refuses a status of the MonitorG1 shape sent under another model", async () => {
    const room = await setup();

    expect(
      await room.l15.request("device:status", {
        deviceInstanceId: deriveDeviceInstanceId(
          room.session.sessionId,
          SECOND_CLIENT_ID,
          "monitor-l15",
        ),
        deviceId: "monitor-l15",
        status: {
          powered: true,
          setupProfileId: "factory",
          pacer: { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false },
          sync: { on: false },
        },
      }),
    ).toMatchObject({ ok: false, error: "invalidPayload" });
  });
});

describe("the actions a MonitorG1 sends (G1-PLT-010)", () => {
  it.each(SENT_BY_G1)(
    "G1-PLT-010 accepts the action %j from a MonitorG1 and logs it",
    async (action) => {
      const room = await setup();

      expect(await room.g1.request("device:action", action)).toEqual({ ok: true });

      expect(loggedTypes(room)).toContain(action["type"]);
    },
  );

  it.each(SENT_BY_G1)(
    "G1-PLT-010 accepts the action %j from a MonitorG1 as a device:event entry too",
    async (action) => {
      const room = await setup();

      expect(await room.g1.request("device:event", entryOf(action))).toEqual({ ok: true });
    },
  );

  it.each(REFUSED_FROM_G1)(
    "G1-PLT-010 refuses the action %j from a MonitorG1 with unauthorized and logs nothing",
    async (action) => {
      const room = await setup();

      expect(await room.g1.request("device:action", action)).toMatchObject({
        ok: false,
        error: "unauthorized",
      });

      expect(loggedTypes(room)).not.toContain(action["type"]);
    },
  );

  it.each(REFUSED_FROM_G1)(
    "G1-PLT-010 refuses the action %j from a MonitorG1 as a device:event entry too",
    async (action) => {
      const room = await setup();

      expect(await room.g1.request("device:event", entryOf(action))).toMatchObject({
        ok: false,
        error: "unauthorized",
      });

      expect(loggedTypes(room)).not.toContain(action["type"]);
    },
  );

  it("G1-PLT-010 the MonitorL15 of the same session still sends the actions the MonitorG1 may not", async () => {
    const room = await setup();

    for (const action of REFUSED_FROM_G1.slice(0, 4)) {
      expect(await room.l15.request("device:action", action)).toEqual({ ok: true });
    }
  });

  it("G1-PLT-010 tells an instructor the actions the MonitorG1 sent, as device entries", async () => {
    const room = await setup();
    const instructor = await room.harness.joinInstructor(room.session);

    await room.g1.request("device:action", { type: "syncChanged", on: true, at: 5 });

    const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
    expect(logged).toMatchObject({ source: "device", type: "syncChanged" });
  });
});

/** A validated `pacingChanged` with the given rate. */
function pacingAction(rateBpm: number): DeviceAction {
  return DeviceActionSchema.parse(pacing({ rateBpm }));
}

describe("the action limits of MonitorG1 (G1-PLT-020)", () => {
  it.each([50, 75, 100, 120, 150, 170, 200, 360])(
    "G1-PLT-020 accepts a shock of %s J from a MonitorG1",
    async (energyJ) => {
      const room = await setup();

      expect(await room.g1.request("device:action", shock(energyJ))).toEqual({ ok: true });
    },
  );

  it.each([1, 49, 51, 74, 130, 199, 201, 300, 361, 0])(
    "G1-PLT-020 refuses a shock of %s J from a MonitorG1 with invalidPayload and logs nothing",
    async (energyJ) => {
      const room = await setup();

      expect(await room.g1.request("device:action", shock(energyJ))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
      expect(loggedTypes(room)).not.toContain("defibrillate");
    },
  );

  it("refuses 130 J and 300 J as device:event entries too, and accepts 120 J and 360 J", async () => {
    const room = await setup();

    for (const energyJ of [130, 300]) {
      expect(await room.g1.request("device:event", entryOf(shock(energyJ)))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    for (const energyJ of [120, 360]) {
      expect(await room.g1.request("device:event", entryOf(shock(energyJ)))).toEqual({ ok: true });
    }
  });

  it.each([30, 100, 180])(
    "G1-PLT-020 accepts the pacing rate %s ppm from a MonitorG1",
    async (rateBpm) => {
      const room = await setup();

      expect(await room.g1.request("device:action", pacing({ rateBpm }))).toEqual({ ok: true });
    },
  );

  it.each([29, 181, 210, 300])(
    "G1-PLT-020 refuses the pacing rate %s ppm from a MonitorG1 with invalidPayload",
    async (rateBpm) => {
      const room = await setup();

      expect(await room.g1.request("device:action", pacing({ rateBpm }))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
      expect(loggedTypes(room)).not.toContain("pacingChanged");
    },
  );

  it.each([0, 60, 200])(
    "G1-PLT-020 accepts the pacing current %s mA from a MonitorG1",
    async (currentMa) => {
      const room = await setup();

      expect(await room.g1.request("device:action", pacing({ currentMa }))).toEqual({ ok: true });
    },
  );

  it("refuses the pacing rate 29 and 181 ppm as device:event entries too", async () => {
    const room = await setup();

    for (const rateBpm of [29, 181]) {
      expect(await room.g1.request("device:event", entryOf(pacing({ rateBpm })))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    for (const rateBpm of [30, 180]) {
      expect(await room.g1.request("device:event", entryOf(pacing({ rateBpm })))).toEqual({
        ok: true,
      });
    }
  });

  it("G1-PLT-020 the schema of the action allows the mode nonDemand, the device does not send it", async () => {
    const room = await setup();

    expect(DeviceActionSchema.safeParse(pacing({ mode: "nonDemand" })).success).toBe(true);
    expect(await room.g1.request("device:action", pacing({ mode: "demand" }))).toEqual({
      ok: true,
    });
  });

  it("the limit check names the model: 130 J and 181 ppm are refused for monitor-g1", () => {
    const entry = (energyJ: number): EventLogEntry =>
      EventLogEntrySchema.parse(entryOf(shock(energyJ)));

    expect(entryLimitViolation("monitor-g1", entry(120))).toBeUndefined();
    expect(entryLimitViolation("monitor-g1", entry(130))).toMatch(/energy/u);
    expect(entryLimitViolation("monitor-d3", entry(130))).toMatch(/energy/u);
    expect(actionLimitViolation("monitor-g1", pacingAction(181))).toMatch(/rate/u);
    expect(actionLimitViolation("monitor-g1", pacingAction(180))).toBeUndefined();
    expect(actionLimitViolation("monitor-d3", pacingAction(181))).toBeUndefined();
  });

  it("the table gives MonitorG1 a range and an energy list, like every model with therapy", () => {
    expect(DEVICE_ACTION_LIMITS["monitor-g1"].pacingRateBpm).toEqual({ min: 30, max: 180 });
    expect(DEVICE_ACTION_LIMITS["monitor-g1"].pacingCurrentMa).toEqual({ min: 0, max: 200 });
    expect(DEVICE_ACTION_LIMITS["monitor-g1"].shockEnergiesJ).toHaveLength(8);
  });

  it("a MonitorB8 and a MonitorG1 are checked each by their own limits", async () => {
    const room = await setup();

    expect(await room.b8.request("device:action", shock(200))).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(await room.g1.request("device:action", shock(200))).toEqual({ ok: true });
  });
});
