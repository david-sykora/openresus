import { afterEach, describe, expect, it } from "vitest";

import { ClientIdSchema, ScenarioIdSchema } from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";
import { findBuiltinScenario } from "@openresus/scenario-engine";

import { deriveDeviceInstanceId } from "./device-instance-id.js";
import { FIRST_CLIENT_ID, SECOND_CLIENT_ID, startGatewayServer } from "./fixtures.test-support.js";
import { joinLockRefusal } from "./monitor-model.js";
import { lastState } from "./run-record-fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const THIRD_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000003");
const ALS_ADULT = ScenarioIdSchema.parse("als-adult");

describe("joinLockRefusal (MP-06)", () => {
  it("MP-06 refuses a model that cannot run the scenario with scenarioNeedsMonitor", () => {
    expect(joinLockRefusal(ALS_ADULT, "monitor-b8", findBuiltinScenario)).toMatchObject({
      ok: false,
      error: "scenarioNeedsMonitor",
    });
  });

  it("MP-06 refuses no model for a stored scenario that is not a built-in one", () => {
    expect(
      joinLockRefusal(
        ScenarioIdSchema.parse("no-such-scenario"),
        "monitor-b8",
        findBuiltinScenario,
      ),
    ).toBeUndefined();
  });

  it("MP-06 lets a model that can run the scenario, and any model without one, through", () => {
    expect(joinLockRefusal(ALS_ADULT, "monitor-l15", findBuiltinScenario)).toBeUndefined();
    expect(joinLockRefusal(null, "monitor-b8", findBuiltinScenario)).toBeUndefined();
  });
});

interface Room {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly instructor: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-b8"]);
  const instructor = await harness.joinInstructor(session);
  return { harness, session, instructor };
}

async function choose(room: Room, scenarioId: string | null): Promise<unknown> {
  return room.instructor.request("instructor:command", { type: "selectScenario", scenarioId });
}

function storedDevices(room: Room): number {
  return room.harness.storage.sessionDevices.listBySession(room.session.sessionId).length;
}

describe("session:join against the scenario of the session (MP-06)", () => {
  it("MP-06 refuses a MonitorB8 with scenarioNeedsMonitor while als-adult is chosen, and joins nothing", async () => {
    const room = await setup();
    expect(await choose(room, "als-adult")).toEqual({ ok: true });

    await expect(
      room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8"),
    ).rejects.toThrow("scenarioNeedsMonitor");

    expect(storedDevices(room)).toBe(0);
    expect(lastState(room.instructor).devices).toEqual([]);
    expect(
      room.harness.storage.sessionDevices.findByInstance(
        room.session.sessionId,
        deriveDeviceInstanceId(room.session.sessionId, FIRST_CLIENT_ID, "monitor-b8"),
      ),
    ).toBeUndefined();
    expect(room.harness.storage.sessions.findById(room.session.sessionId)?.scenarioId).toBe(
      "als-adult",
    );
  });

  it("MP-06 a MonitorL15 joins the same session", async () => {
    const room = await setup();
    await choose(room, "als-adult");

    await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-l15");
    await room.instructor.roundTrip();

    expect(lastState(room.instructor).devices.map((device) => device.deviceId)).toEqual([
      "monitor-l15",
    ]);
  });

  it("MP-06 any model joins a session without a scenario, and one whose scenario needs no therapy", async () => {
    const room = await setup();

    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
    expect(await choose(room, "stroke")).toEqual({ ok: true });
    await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-b8");

    expect(storedDevices(room)).toBe(2);
  });

  it("MP-06 refuses the join also once the run has started and the scenario has ended", async () => {
    const room = await setup();
    await choose(room, "als-adult");
    await room.instructor.request("instructor:command", { type: "startRun" });
    await room.instructor.request("instructor:command", { type: "endScenario" });

    await expect(
      room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8"),
    ).rejects.toThrow("scenarioNeedsMonitor");
  });

  it("MP-06 joins again once the scenario is dropped", async () => {
    const room = await setup();
    await choose(room, "als-adult");
    await choose(room, null);

    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");

    expect(storedDevices(room)).toBe(1);
  });

  it("MP-06 admits a known MonitorB8 instance that rejoins after the scenario was chosen, and refuses a new clientId of the same model", async () => {
    const room = await setup();
    const first = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
    await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-l15");
    await room.instructor.roundTrip();
    // A MonitorL15 is connected, so one of the two monitors can run it (MP-04).
    expect(await choose(room, "als-adult")).toEqual({ ok: true });

    first.close();
    await first.closed();
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");

    expect(storedDevices(room)).toBe(2);
    await expect(
      room.harness.joinDevice(room.session, THIRD_CLIENT_ID, "monitor-b8"),
    ).rejects.toThrow("scenarioNeedsMonitor");
    expect(storedDevices(room)).toBe(2);
  });

  it("MP-06 refuses a known instance that the instructor removed, with conflict", async () => {
    const room = await setup();
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8");
    await room.instructor.roundTrip();
    const [device] = lastState(room.instructor).devices;
    await room.instructor.request("instructor:command", {
      type: "removeDevice",
      deviceInstanceId: device?.deviceInstanceId,
    });

    await expect(
      room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-b8"),
    ).rejects.toThrow("conflict");
  });

  it("MP-06 checks allowedDevices first: a model the session does not allow is unauthorized", async () => {
    const room = await setup();
    await choose(room, "als-adult");

    await expect(
      room.harness.joinDevice(room.session, FIRST_CLIENT_ID, "monitor-d3"),
    ).rejects.toThrow("unauthorized");
  });
});
