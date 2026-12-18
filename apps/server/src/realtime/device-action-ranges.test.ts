import { afterEach, describe, expect, it } from "vitest";

import { DeviceActionSchema, EventLogEntrySchema } from "@openresus/protocol";
import type { CreateSessionResponse, DeviceAction } from "@openresus/protocol";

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
  readonly l15: TestClient;
  readonly c3: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-c3"]);
  const l15 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-l15");
  const c3 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-c3");
  return { harness, session, l15, c3 };
}

function pacing(fields: Record<string, unknown>, at = 1000): Record<string, unknown> {
  return {
    type: "pacingChanged",
    on: true,
    rateBpm: 70,
    currentMa: 80,
    mode: "demand",
    paused: false,
    at,
    ...fields,
  };
}

function shock(energyJ: number, at = 2000): Record<string, unknown> {
  return { type: "defibrillate", energyJ, synchronized: false, shockNumber: 1, at };
}

function loggedTypes(room: Room): readonly string[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId).map((e) => e.type);
}

describe("pacingChanged is checked against the model that sends it (CP-06)", () => {
  it.each([40, 100, 170])("CP-06 accepts the rate %s from a MonitorL15", async (rateBpm) => {
    const room = await setup();

    expect(await room.l15.request("device:action", pacing({ rateBpm }))).toEqual({ ok: true });
  });

  it.each([30, 39, 171, 300])("CP-06 refuses the rate %s from a MonitorL15", async (rateBpm) => {
    const room = await setup();

    expect(await room.l15.request("device:action", pacing({ rateBpm }))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(loggedTypes(room)).not.toContain("pacingChanged");
  });

  it.each([30, 150, 300])("CP-06 accepts the rate %s from a MonitorC3", async (rateBpm) => {
    const room = await setup();

    expect(await room.c3.request("device:action", pacing({ rateBpm }))).toEqual({ ok: true });
  });

  it.each([29, 301])("CP-06 refuses the rate %s from a MonitorC3", async (rateBpm) => {
    const room = await setup();

    expect(await room.c3.request("device:action", pacing({ rateBpm }))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });

  it.each([0, 100, 200])("CP-06 accepts the current %s mA from a MonitorL15", async (currentMa) => {
    const room = await setup();

    expect(await room.l15.request("device:action", pacing({ currentMa }))).toEqual({ ok: true });
  });

  it.each([0, 150])("CP-06 accepts the current %s mA from a MonitorC3", async (currentMa) => {
    const room = await setup();

    expect(await room.c3.request("device:action", pacing({ currentMa }))).toEqual({ ok: true });
  });

  it.each([151, 200])("CP-06 refuses the current %s mA from a MonitorC3", async (currentMa) => {
    const room = await setup();

    expect(await room.c3.request("device:action", pacing({ currentMa }))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(loggedTypes(room)).not.toContain("pacingChanged");
  });

  it("C3-PAC-100 CP-06 accepts OVERDRIVE and the stopped pause from a MonitorC3 and logs the new fields", async () => {
    const room = await setup();
    const action = pacing({ rateBpm: 300, overdrive: true, paused: true, pauseKind: "stopped" });

    expect(await room.c3.request("device:action", action)).toEqual({ ok: true });

    const entry = room.harness.storage.eventLog
      .listBySession(room.session.sessionId)
      .find((logged) => logged.type === "pacingChanged");
    expect(entry?.payload).toMatchObject({ overdrive: true, pauseKind: "stopped", rateBpm: 300 });
  });

  it("CP-06 still accepts a MonitorL15 payload without overdrive and pauseKind", async () => {
    const room = await setup();

    expect(await room.l15.request("device:action", pacing({}))).toEqual({ ok: true });
  });
});

describe("defibrillate is checked against the energy list of the model (CP-06)", () => {
  it.each([2, 9, 10, 20, 200, 360])("CP-06 accepts %s J from a MonitorL15", async (energyJ) => {
    const room = await setup();

    expect(await room.l15.request("device:action", shock(energyJ))).toEqual({ ok: true });
  });

  it.each([11, 12, 201, 245])("CP-06 refuses %s J from a MonitorL15", async (energyJ) => {
    const room = await setup();

    expect(await room.l15.request("device:action", shock(energyJ))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(loggedTypes(room)).not.toContain("defibrillate");
  });

  it.each([2, 3, 4, 5, 10, 15, 100, 195, 200])(
    "CP-06 accepts %s J from a MonitorC3",
    async (energyJ) => {
      const room = await setup();

      expect(await room.c3.request("device:action", shock(energyJ))).toEqual({ ok: true });
    },
  );

  it.each([6, 7, 9, 11, 12, 205, 225, 360])(
    "CP-06 refuses %s J from a MonitorC3",
    async (energyJ) => {
      const room = await setup();

      expect(await room.c3.request("device:action", shock(energyJ))).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
      expect(loggedTypes(room)).not.toContain("defibrillate");
    },
  );
});

/** The 12-lead record a monitor reports. */
const TWELVE_LEAD = {
  type: "twelveLeadAcquired",
  reportId: "423e4567-e89b-42d3-a456-426614174003",
  at: 22_000,
  windowStartMs: 12_000,
  ageYears: 50,
  ageDefaulted: true,
  sex: "male",
  sexDefaulted: true,
};

describe("the actions MonitorC3 may send (CP-01)", () => {
  it("CP-01 refuses eventMarked from a MonitorC3 and accepts it from a MonitorL15", async () => {
    const room = await setup();
    const input = { type: "eventMarked", eventKey: "oxygen", at: 1000 };

    expect(await room.c3.request("device:action", input)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(await room.l15.request("device:action", input)).toEqual({ ok: true });
  });

  it.each(["c3", "l15"] as const)(
    "FD-10 accepts reportTransmitted from the %s model and an instructor sees the device entry",
    async (model) => {
      const room = await setup();
      const instructor = await room.harness.joinInstructor(room.session);
      const sender = model === "c3" ? room.c3 : room.l15;
      const input = {
        type: "reportTransmitted",
        reportKind: "twelveLead",
        site: "Site 1",
        at: 1000,
      };

      expect(await sender.request("device:action", input)).toEqual({ ok: true });

      const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
      expect(logged).toMatchObject({
        source: "device",
        type: "reportTransmitted",
        payload: { reportKind: "twelveLead", site: "Site 1", at: 1000 },
      });
      expect(loggedTypes(room)).toContain("reportTransmitted");
    },
  );

  it("FD-10 refuses a reportTransmitted of a MonitorC3 with an unknown report kind or an empty site", async () => {
    const room = await setup();
    const base = { type: "reportTransmitted", reportKind: "twelveLead", site: "Site 1", at: 1000 };

    for (const bad of [{ reportKind: "print" }, { site: "" }]) {
      expect(await room.c3.request("device:action", { ...base, ...bad })).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    expect(loggedTypes(room)).not.toContain("reportTransmitted");
  });

  it.each(["c3", "l15"] as const)(
    "accepts twelveLeadAcquired with the fields of a record from the %s model and logs it",
    async (model) => {
      const room = await setup();

      expect(
        await (model === "c3" ? room.c3 : room.l15).request("device:action", TWELVE_LEAD),
      ).toEqual({ ok: true });
      expect(loggedTypes(room)).toContain("twelveLeadAcquired");
    },
  );

  it.each([
    ["without a window start", { windowStartMs: undefined }],
    ["without an age", { ageYears: undefined }],
    ["with an age of 121", { ageYears: 121 }],
    ["with an age of -1", { ageYears: -1 }],
    ["with a report id that is not a UUID", { reportId: "r1" }],
    ["without a sex", { sex: undefined }],
    [
      "with an old payload of type and time only",
      {
        reportId: undefined,
        windowStartMs: undefined,
        ageYears: undefined,
        ageDefaulted: undefined,
        sex: undefined,
        sexDefaulted: undefined,
      },
    ],
  ])(
    "refuses twelveLeadAcquired %s from a MonitorC3 with invalidPayload",
    async (_label, override) => {
      const room = await setup();

      expect(await room.c3.request("device:action", { ...TWELVE_LEAD, ...override })).toMatchObject(
        { ok: false, error: "invalidPayload" },
      );
      expect(loggedTypes(room)).not.toContain("twelveLeadAcquired");
    },
  );

  it.each([
    { type: "syncChanged", on: true, mode: "autoSync", at: 1000 },
    { type: "cprMetronome", on: true, continuous: true, patient: "child", at: 1001 },
    { type: "cprMetronome", on: false, at: 1002 },
    { type: "analysisStarted", at: 1003 },
    { type: "powerChanged", on: true, at: 1004 },
  ])("CP-06 accepts the MonitorC3 action %j", async (action) => {
    const room = await setup();

    expect(await room.c3.request("device:action", action)).toEqual({ ok: true });
  });

  it("CP-06 refuses a metronome that states a ratio and continuous compressions", async () => {
    const room = await setup();

    expect(
      await room.c3.request("device:action", {
        type: "cprMetronome",
        on: true,
        ratio: "30:2",
        continuous: true,
        at: 1000,
      }),
    ).toMatchObject({ ok: false, error: "invalidPayload" });
  });
});

describe("the same limits apply to an action logged as a device event (CP-06)", () => {
  function entry(type: string, payload: Record<string, unknown>): Record<string, unknown> {
    return { seq: 0, sessionTimeMs: 0, source: "device", type, payload };
  }

  it("CP-06 refuses a pacingChanged entry outside the range of the sending model", async () => {
    const room = await setup();
    const payload = { on: true, rateBpm: 30, currentMa: 80, mode: "demand", paused: false, at: 1 };

    expect(await room.l15.request("device:event", entry("pacingChanged", payload))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(await room.c3.request("device:event", entry("pacingChanged", payload))).toEqual({
      ok: true,
    });
  });

  it("CP-06 refuses a defibrillate entry with an energy that is not in the list of the model", async () => {
    const room = await setup();
    const payload = { energyJ: 250, synchronized: false, shockNumber: 1, at: 1 };

    expect(await room.l15.request("device:event", entry("defibrillate", payload))).toEqual({
      ok: true,
    });
    expect(await room.c3.request("device:event", entry("defibrillate", payload))).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
  });
});

describe("actionLimitViolation and entryLimitViolation", () => {
  const pacingAction = (rateBpm: number, currentMa: number): DeviceAction =>
    DeviceActionSchema.parse(pacing({ rateBpm, currentMa }));

  it("CP-06 finds nothing to refuse for an unknown model or for an action without limits", () => {
    expect(actionLimitViolation("monitor-x9", pacingAction(300, 200))).toBeUndefined();
    expect(actionLimitViolation("monitor-c3", pacingAction(30, 0))).toBeUndefined();
    const analysis = DeviceActionSchema.parse({ type: "analysisStarted", at: 1 });
    expect(actionLimitViolation("monitor-c3", analysis)).toBeUndefined();
  });

  it("CP-06 names the field that is outside the range", () => {
    expect(actionLimitViolation("monitor-c3", pacingAction(300, 151))).toMatch(/current/u);
    expect(actionLimitViolation("monitor-l15", pacingAction(30, 80))).toMatch(/rate/u);
    expect(actionLimitViolation("monitor-c3", DeviceActionSchema.parse(shock(11)))).toMatch(
      /energy/u,
    );
  });

  it("CP-06 finds nothing to refuse in an entry of another type", () => {
    const started = EventLogEntrySchema.parse({
      seq: 0,
      sessionTimeMs: 0,
      source: "server",
      type: "sessionStarted",
      payload: {},
    });
    expect(entryLimitViolation("monitor-c3", started)).toBeUndefined();
    expect(entryLimitViolation("monitor-x9", started)).toBeUndefined();
  });
});
