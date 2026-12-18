import { afterEach, describe, expect, it } from "vitest";

import {
  DeviceConditionsEnvelopeSchema,
  monitorC3AedTrainingProfile,
  monitorC3FactoryProfile,
} from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import { THIRD_CLIENT_ID, commandsOf } from "./device-command-fixtures.test-support.js";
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
  readonly instructor: TestClient;
  readonly l15: TestClient;
  readonly c3: TestClient;
  readonly c3Id: string;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-c3"]);
  const l15 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-l15");
  const c3 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-c3");
  const instructor = await harness.joinInstructor(session);
  await instructor.roundTrip();
  return {
    harness,
    session,
    instructor,
    l15,
    c3,
    c3Id: deriveDeviceInstanceId(session.sessionId, SECOND_CLIENT_ID, "monitor-c3"),
  };
}

function command(room: Room, fields: Record<string, unknown>): Promise<unknown> {
  return room.instructor.request("instructor:command", {
    deviceInstanceId: room.c3Id,
    ...fields,
  });
}

describe("the device commands reach a MonitorC3 (CP-05)", () => {
  it("CP-05 sends the condition commands to the MonitorC3 only", async () => {
    const room = await setup();

    expect(await command(room, { type: "setAuxPower", on: true })).toEqual({ ok: true });
    expect(await command(room, { type: "setTherapyCable", connected: false })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "setNextNibpFailure", kind: "motion" })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "failNibpNow", kind: "airLeak" })).toEqual({ ok: true });

    await room.c3.roundTrip();
    await room.l15.roundTrip();
    expect(commandsOf(room.c3)).toEqual([
      { type: "setAuxPower", on: true },
      { type: "setTherapyCable", connected: false },
      { type: "setNextNibpFailure", kind: "motion" },
      { type: "failNibpNow", kind: "airLeak" },
    ]);
    expect(commandsOf(room.l15)).toEqual([]);
  });

  it("CP-04 tells the instructors the conditions of the MonitorC3 with its own field names", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setAuxPower", on: true });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "weakPulse" });
    await command(room, { type: "setBattery", well: 2, levelPercent: 33 });

    const envelopes = await room.instructor.waitForCount("device:conditions", 5);
    expect(DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1))).toEqual({
      deviceInstanceId: room.c3Id,
      deviceId: "monitor-c3",
      conditions: { slot2: 33, mains: true, therapyCable: false, nextNibpFailure: "weakPulse" },
    });
  });

  it("CP-05 sends the override of the next decision to the MonitorC3 and the MonitorL15", async () => {
    const room = await setup();

    await room.instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });

    expect(await room.c3.next("device:command")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    expect(await room.l15.next("device:command")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
  });

  it("CP-02 sends a MonitorC3 setup profile as a snapshot of its own model", async () => {
    const room = await setup();

    expect(
      await command(room, { type: "setDeviceSetupProfile", profileId: "aed-training" }),
    ).toEqual({ ok: true });

    expect(await room.c3.next("device:command")).toEqual({
      type: "applySetupProfile",
      profileId: "aed-training",
      profile: monitorC3AedTrainingProfile,
    });
    await room.l15.roundTrip();
    expect(commandsOf(room.l15)).toEqual([]);
  });

  it("CP-02 applies the session default of the MonitorC3 model to a joining MonitorC3", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", {
      type: "setDefaultSetupProfile",
      deviceId: "monitor-c3",
      profileId: "factory",
    });
    const third = await room.harness.joinDevice(room.session, THIRD_CLIENT_ID, "monitor-c3");

    await third.waitForCount("device:command", 1);
    expect(commandsOf(third)).toEqual([
      { type: "applySetupProfile", profileId: "factory", profile: monitorC3FactoryProfile },
    ]);
  });

  it("CP-02 refuses a profile the MonitorC3 does not have, though the MonitorL15 has it", async () => {
    const room = await setup();

    expect(
      await command(room, { type: "setDeviceSetupProfile", profileId: "aed-passcode" }),
    ).toMatchObject({
      ok: false,
      error: "notFound",
    });
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: "monitor-c3",
        profileId: "aed-passcode",
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
  });
});
