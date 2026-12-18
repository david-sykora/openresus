import { afterEach, describe, expect, it } from "vitest";

import { ClientIdSchema, SessionStateSchema } from "@openresus/protocol";
import type { ClientId, DeviceId } from "@openresus/protocol";
import { BUILTIN_SCENARIOS } from "@openresus/scenario-engine";

import { FIRST_CLIENT_ID, SECOND_CLIENT_ID, startGatewayServer } from "../fixtures.test-support.js";
import { lastState, send, storedOfTypes } from "../run-record-fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "../fixtures.test-support.js";
import type { RecordRoom } from "../run-record-fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const THIRD_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000003");
const CLIENT_IDS: readonly ClientId[] = [FIRST_CLIENT_ID, SECOND_CLIENT_ID, THIRD_CLIENT_ID];

/** The scenarios of the built-in set that need a device action a MonitorB8 cannot send. */
const THERAPY_SCENARIOS: readonly string[] = [
  "acs-stemi",
  "als-adult",
  "als-child",
  "arrest-pregnancy",
  "bradycardia-pacing",
  "drowning",
  "hypothermic-arrest",
  "pulmonary-embolism",
  "tachycardia-pulse",
];

interface ModelRoom extends RecordRoom {
  /** The joined device of each model, in the order the models were given. */
  readonly devices: readonly TestClient[];
}

/** A session of all four models with an instructor and a connected device for each model given. */
async function roomWith(models: readonly DeviceId[]): Promise<ModelRoom> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession([
    "monitor-l15",
    "monitor-c3",
    "monitor-b8",
    "monitor-d3",
  ]);
  const instructor = await harness.joinInstructor(session);
  const devices: TestClient[] = [];
  for (const [index, model] of models.entries()) {
    const clientId = CLIENT_IDS.at(index) ?? FIRST_CLIENT_ID;
    devices.push(await harness.joinDevice(session, clientId, model));
  }
  await instructor.roundTrip();
  return { harness, session, instructor, devices };
}

function deviceAt(room: ModelRoom, index: number): TestClient {
  const device = room.devices.at(index);
  if (device === undefined) {
    throw new Error(`the room has no device ${String(index)}`);
  }
  return device;
}

/** Closes a device and waits until the instructor's state shows `connected` devices. */
async function disconnect(room: ModelRoom, device: TestClient, connected: number): Promise<void> {
  device.close();
  await device.closed();
  while (lastState(room.instructor).devices.filter((entry) => entry.connected).length > connected) {
    await room.instructor.next("session:state");
  }
}

describe("MP-04 selectScenario against the connected monitors", () => {
  it("MP-04 accepts every built-in scenario while no monitor is connected", async () => {
    const room = await roomWith([]);

    for (const scenario of BUILTIN_SCENARIOS) {
      expect(await send(room, { type: "selectScenario", scenarioId: scenario.id })).toEqual({
        ok: true,
      });
    }
    expect(BUILTIN_SCENARIOS).toHaveLength(26);
  });

  it("MP-04 refuses a scenario with therapy with unsupportedMonitor, as a conflict, when only a MonitorB8 is connected", async () => {
    const room = await roomWith(["monitor-b8"]);
    const logged = storedOfTypes(room, ["scenarioSelected", "selectChecklist"]).length;

    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toEqual({
      ok: false,
      error: "conflict",
      message: "unsupportedMonitor",
    });

    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBeNull();
    expect(storedOfTypes(room, ["scenarioSelected", "selectChecklist"])).toHaveLength(logged);
    expect(lastState(room.instructor).scenario).toBeNull();
  });

  it.each(THERAPY_SCENARIOS)("MP-04 refuses %s for a lone MonitorB8", async (scenarioId) => {
    const room = await roomWith(["monitor-b8"]);

    expect(await send(room, { type: "selectScenario", scenarioId })).toMatchObject({
      ok: false,
      message: "unsupportedMonitor",
    });
  });

  it.each(["post-rosc-adult", "stroke", "traumatic-arrest"])(
    "MP-04 accepts %s for a lone MonitorB8: it needs no therapy",
    async (scenarioId) => {
      const room = await roomWith(["monitor-b8"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
      expect(lastState(room.instructor).scenario?.scenarioId).toBe(scenarioId);
    },
  );

  it.each(THERAPY_SCENARIOS)(
    "MP-04 accepts %s when a MonitorB8 and a MonitorL15 are connected",
    async (scenarioId) => {
      const room = await roomWith(["monitor-b8", "monitor-l15"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toMatchObject({ ok: true });
    },
  );

  it.each(["acs-stemi", "stroke", "als-child", "post-rosc-adult", "als-adult"])(
    "MP-04 refuses %s for a lone MonitorD3: its checklist waits for a 12-lead",
    async (scenarioId) => {
      const room = await roomWith(["monitor-d3"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toMatchObject({
        ok: false,
        message: "unsupportedMonitor",
      });
    },
  );

  it.each(["anaphylaxis", "traumatic-arrest", "newborn-life-support"])(
    "MP-04 accepts %s for a lone MonitorD3: it needs no 12-lead",
    async (scenarioId) => {
      const room = await roomWith(["monitor-d3"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
    },
  );

  it("MP-04 a MonitorD3 and a MonitorL15 together run what the D3 alone cannot", async () => {
    const room = await roomWith(["monitor-d3", "monitor-l15"]);

    expect(await send(room, { type: "selectScenario", scenarioId: "acs-stemi" })).toEqual({
      ok: true,
    });
  });

  it("MP-04 a disconnected monitor does not restrict and does not enable", async () => {
    const room = await roomWith(["monitor-b8", "monitor-l15"]);
    await disconnect(room, deviceAt(room, 1), 1);

    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toMatchObject({
      ok: false,
      message: "unsupportedMonitor",
    });
  });

  it("MP-04 a session whose monitors are all disconnected accepts every scenario", async () => {
    const room = await roomWith(["monitor-b8"]);
    await disconnect(room, deviceAt(room, 0), 0);

    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toEqual({
      ok: true,
    });
  });

  it("MP-04 a removed monitor does not restrict and does not enable", async () => {
    const room = await roomWith(["monitor-b8", "monitor-l15"]);
    const l15 = lastState(room.instructor).devices.find(
      (device) => device.deviceId === "monitor-l15",
    );
    await send(room, { type: "removeDevice", deviceInstanceId: l15?.deviceInstanceId });
    await room.instructor.roundTrip();

    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toMatchObject({
      ok: false,
      message: "unsupportedMonitor",
    });

    const b8Instance = lastState(room.instructor).devices.find(
      (device) => device.deviceId === "monitor-b8",
    );
    await send(room, { type: "removeDevice", deviceInstanceId: b8Instance?.deviceInstanceId });
    await room.instructor.roundTrip();
    await deviceAt(room, 0).closed();

    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toEqual({
      ok: true,
    });
  });

  it("MP-04 checks the phase first: a started run answers wrongPhase, not unsupportedMonitor", async () => {
    const room = await roomWith(["monitor-b8"]);
    await send(room, { type: "startRun" });

    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toMatchObject({
      message: "wrongPhase",
    });
  });

  it("MP-04 checks the unknown id before the monitors: notFound, not unsupportedMonitor", async () => {
    const room = await roomWith(["monitor-b8"]);

    expect(
      await send(room, { type: "selectScenario", scenarioId: "no-such-scenario" }),
    ).toMatchObject({ ok: false, error: "notFound" });
  });

  it("MP-04 drops the scenario with null while only a MonitorB8 is connected", async () => {
    const room = await roomWith(["monitor-b8"]);
    await send(room, { type: "selectScenario", scenarioId: "stroke" });

    expect(await send(room, { type: "selectScenario", scenarioId: null })).toEqual({ ok: true });
  });

  it("the session state carries no monitor model", async () => {
    const room = await roomWith(["monitor-b8"]);

    expect(Object.keys(SessionStateSchema.parse(lastState(room.instructor)))).not.toContain(
      "monitorModel",
    );
  });
});
