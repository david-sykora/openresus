import { afterEach, describe, expect, it } from "vitest";

import { ScenarioIdSchema } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";
import { BUILTIN_SCENARIOS, findBuiltinScenario } from "@openresus/scenario-engine";

import { FIRST_CLIENT_ID, SECOND_CLIENT_ID, startGatewayServer } from "./fixtures.test-support.js";
import { joinLockRefusal } from "./monitor-model.js";
import { lastState, send } from "./run-record-fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";
import type { RecordRoom } from "./run-record-fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The 10 built-in scenarios a MonitorG1 can run (G1-PLT-070). */
const SCENARIOS_FOR_G1 = [
  "anaphylaxis",
  "chest-trauma",
  "child-trauma",
  "head-injury",
  "motorcycle-impalement",
  "newborn-life-support",
  "seizure-hypoglycaemia",
  "sick-child-abcde",
  "trauma-haemorrhage",
  "traumatic-arrest",
] as const;

/** The 16 built-in scenarios a MonitorG1 cannot run: each waits for a 12-lead (G1-PLT-070). */
const SCENARIOS_NOT_FOR_G1 = [
  "acs-stemi",
  "acute-dyspnoea",
  "als-adult",
  "als-child",
  "arrest-pregnancy",
  "bradycardia-pacing",
  "drowning",
  "hyperkalaemia",
  "hypothermic-arrest",
  "poisoning",
  "post-rosc-adult",
  "post-rosc-child",
  "pulmonary-embolism",
  "sepsis",
  "stroke",
  "tachycardia-pulse",
] as const;

interface ModelRoom extends RecordRoom {
  /** The joined device of each model, in the order the models were given. */
  readonly devices: readonly TestClient[];
}

/** A session of all five models with an instructor and a connected device for each model given. */
async function roomWith(models: readonly DeviceId[]): Promise<ModelRoom> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession([
    "monitor-l15",
    "monitor-c3",
    "monitor-b8",
    "monitor-d3",
    "monitor-g1",
  ]);
  const instructor = await harness.joinInstructor(session);
  const devices: TestClient[] = [];
  const clientIds = [FIRST_CLIENT_ID, SECOND_CLIENT_ID];
  for (const [index, model] of models.entries()) {
    devices.push(await harness.joinDevice(session, clientIds.at(index) ?? FIRST_CLIENT_ID, model));
  }
  await instructor.roundTrip();
  return { harness, session, instructor, devices };
}

describe("selectScenario against a connected MonitorG1", () => {
  it("G1-PLT-070 the two lists cover every built-in scenario once, 10 and 16", () => {
    const listed = [...SCENARIOS_FOR_G1, ...SCENARIOS_NOT_FOR_G1].sort();
    expect(listed).toEqual(BUILTIN_SCENARIOS.map((scenario) => scenario.id).sort());
    expect(SCENARIOS_FOR_G1).toHaveLength(10);
    expect(SCENARIOS_NOT_FOR_G1).toHaveLength(16);
  });

  it.each(SCENARIOS_FOR_G1)("G1-PLT-070 accepts %s for a lone MonitorG1", async (scenarioId) => {
    const room = await roomWith(["monitor-g1"]);

    expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
    expect(lastState(room.instructor).scenario?.scenarioId).toBe(scenarioId);
  });

  it.each(SCENARIOS_NOT_FOR_G1)(
    "G1-PLT-070 refuses %s for a lone MonitorG1 with unsupportedMonitor",
    async (scenarioId) => {
      const room = await roomWith(["monitor-g1"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({
        ok: false,
        error: "conflict",
        message: "unsupportedMonitor",
      });
      expect(lastState(room.instructor).scenario).toBeNull();
    },
  );

  it.each(["als-adult", "stroke", "post-rosc-adult"])(
    "accepts %s when a MonitorG1 and a MonitorL15 are connected",
    async (scenarioId) => {
      const room = await roomWith(["monitor-g1", "monitor-l15"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
    },
  );

  it("a MonitorG1 and a MonitorB8 together run the 10 scenarios, and acs-stemi through the 12-lead of the MonitorB8", async () => {
    const room = await roomWith(["monitor-g1", "monitor-b8"]);

    for (const scenarioId of [...SCENARIOS_FOR_G1, "acs-stemi"]) {
      expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
    }
  });

  it.each(["als-adult", "hypothermic-arrest"])(
    "a MonitorG1 and a MonitorB8 together still refuse %s: nobody sends the analysis",
    async (scenarioId) => {
      const room = await roomWith(["monitor-g1", "monitor-b8"]);

      expect(await send(room, { type: "selectScenario", scenarioId })).toMatchObject({
        ok: false,
        message: "unsupportedMonitor",
      });
    },
  );

  it("a MonitorG1 does not restrict a session without a connected monitor", async () => {
    const room = await roomWith([]);

    for (const scenarioId of SCENARIOS_NOT_FOR_G1) {
      expect(await send(room, { type: "selectScenario", scenarioId })).toEqual({ ok: true });
    }
  });
});

describe("session:join of a MonitorG1 against the scenario of the session", () => {
  it.each(SCENARIOS_NOT_FOR_G1)(
    "joinLockRefusal refuses a MonitorG1 for %s with scenarioNeedsMonitor",
    (scenarioId) => {
      expect(
        joinLockRefusal(ScenarioIdSchema.parse(scenarioId), "monitor-g1", findBuiltinScenario),
      ).toMatchObject({
        ok: false,
        error: "scenarioNeedsMonitor",
      });
    },
  );

  it.each(SCENARIOS_FOR_G1)("joinLockRefusal lets a MonitorG1 through for %s", (scenarioId) => {
    expect(
      joinLockRefusal(ScenarioIdSchema.parse(scenarioId), "monitor-g1", findBuiltinScenario),
    ).toBeUndefined();
  });

  it("refuses a late MonitorG1 with scenarioNeedsMonitor while als-adult is chosen, and joins nothing", async () => {
    const room = await roomWith([]);
    expect(await send(room, { type: "selectScenario", scenarioId: "als-adult" })).toEqual({
      ok: true,
    });

    await expect(
      room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-g1"),
    ).rejects.toThrow("scenarioNeedsMonitor");

    expect(room.harness.storage.sessionDevices.listBySession(room.session.sessionId)).toEqual([]);
    expect(lastState(room.instructor).devices).toEqual([]);
  });

  it("lets a late MonitorG1 join while a scenario it can run is chosen", async () => {
    const room = await roomWith([]);
    await send(room, { type: "selectScenario", scenarioId: "traumatic-arrest" });

    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-g1");
    await room.instructor.roundTrip();

    expect(lastState(room.instructor).devices.map((device) => device.deviceId)).toEqual([
      "monitor-g1",
    ]);
  });

  it("a MonitorL15 still joins a session whose scenario a MonitorG1 cannot run", async () => {
    const room = await roomWith([]);
    await send(room, { type: "selectScenario", scenarioId: "als-adult" });

    await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-l15");
    await room.instructor.roundTrip();

    expect(lastState(room.instructor).devices.map((device) => device.deviceId)).toEqual([
      "monitor-l15",
    ]);
  });
});
