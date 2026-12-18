import { afterEach, describe, expect, it } from "vitest";

import {
  DeviceConditionsEnvelopeSchema,
  monitorB8AlarmTrainingProfile,
  monitorB8AlsTrainingProfile,
  monitorB8FactoryProfile,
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
  readonly b8: TestClient;
  readonly b8Id: string;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-b8"]);
  const l15 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-l15");
  const b8 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-b8");
  const instructor = await harness.joinInstructor(session);
  await instructor.roundTrip();
  return {
    harness,
    session,
    instructor,
    l15,
    b8,
    b8Id: deriveDeviceInstanceId(session.sessionId, SECOND_CLIENT_ID, "monitor-b8"),
  };
}

function command(room: Room, fields: Record<string, unknown>): Promise<unknown> {
  return room.instructor.request("instructor:command", {
    deviceInstanceId: room.b8Id,
    ...fields,
  });
}

describe("the device commands that reach a MonitorB8 (PR-06)", () => {
  it("PR-06 sends mains, the NIBP failure commands to the MonitorB8 only", async () => {
    const room = await setup();

    expect(await command(room, { type: "setAuxPower", on: false })).toEqual({ ok: true });
    expect(await command(room, { type: "setNextNibpFailure", kind: "timeOut" })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "failNibpNow", kind: "airLeak" })).toEqual({ ok: true });

    await room.b8.roundTrip();
    await room.l15.roundTrip();
    expect(commandsOf(room.b8)).toEqual([
      { type: "setAuxPower", on: false },
      { type: "setNextNibpFailure", kind: "timeOut" },
      { type: "failNibpNow", kind: "airLeak" },
    ]);
    expect(commandsOf(room.l15)).toEqual([]);
  });

  it("PR-06 never sends setTherapyCable to a MonitorB8, though the instructor's command is accepted", async () => {
    const room = await setup();

    expect(await command(room, { type: "setTherapyCable", connected: false })).toEqual({
      ok: true,
    });

    await room.b8.roundTrip();
    expect(commandsOf(room.b8)).toEqual([]);
  });

  it("PR-06 never sends setNextAnalysisOverride to a MonitorB8, only to the MonitorL15", async () => {
    const room = await setup();

    await room.instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });

    expect(await room.l15.next("device:command")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    await room.b8.roundTrip();
    expect(commandsOf(room.b8)).toEqual([]);
  });

  it("PR-06 sends a MonitorB8 the conditions the instructor set before it joined, those it accepts only", async () => {
    const room = await setup();
    await command(room, { type: "setAuxPower", on: false });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "motion" });
    await room.b8.roundTrip();
    const again = await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-b8");

    await again.waitForCount("device:command", 2);
    expect(commandsOf(again)).toEqual([
      { type: "setAuxPower", on: false },
      { type: "setNextNibpFailure", kind: "motion" },
    ]);
  });
});

describe("the conditions of a MonitorB8 (PR-07)", () => {
  it("PR-07 refuses setBattery for a MonitorB8 with invalidPayload, whatever the well", async () => {
    const room = await setup();

    for (const well of [1, 2, 3]) {
      expect(await command(room, { type: "setBattery", well, levelPercent: 50 })).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    await room.b8.roundTrip();
    expect(commandsOf(room.b8)).toEqual([]);
  });

  it("PR-07 stores mains and tells the instructors the conditions with the MonitorB8 fields", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setAuxPower", on: true });

    const envelopes = await room.instructor.waitForCount("device:conditions", 2);
    expect(DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1))).toEqual({
      deviceInstanceId: room.b8Id,
      deviceId: "monitor-b8",
      conditions: { mains: true },
    });
  });

  it("PR-07 keeps the MonitorB8 envelope free of the therapy cable after setTherapyCable", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setAuxPower", on: false });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "weakPulse" });

    const envelopes = await room.instructor.waitForCount("device:conditions", 4);
    const last = DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1));
    expect(last).toEqual({
      deviceInstanceId: room.b8Id,
      deviceId: "monitor-b8",
      conditions: { mains: false, nextNibpFailure: "weakPulse" },
    });
    for (const envelope of envelopes) {
      expect(JSON.stringify(envelope)).not.toMatch(/therapyCable|slot|well/u);
    }
  });
});

describe("the setup profiles of a MonitorB8 (PR-09)", () => {
  it("PR-09 B8-SET-042 sends a MonitorB8 the alarm-training values as a snapshot of its own model", async () => {
    const room = await setup();

    expect(
      await command(room, { type: "setDeviceSetupProfile", profileId: "alarm-training" }),
    ).toEqual({ ok: true });

    expect(await room.b8.next("device:command")).toEqual({
      type: "applySetupProfile",
      profileId: "alarm-training",
      profile: monitorB8AlarmTrainingProfile,
    });
    await room.l15.roundTrip();
    expect(commandsOf(room.l15)).toEqual([]);
  });

  it("PR-09 B8-SET-004 B8-SET-041 accepts als-training as the session default of monitor-b8 and applies it to a joining MonitorB8", async () => {
    const room = await setup();

    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: "monitor-b8",
        profileId: "als-training",
      }),
    ).toEqual({ ok: true });
    const third = await room.harness.joinDevice(room.session, THIRD_CLIENT_ID, "monitor-b8");

    await third.waitForCount("device:command", 1);
    expect(commandsOf(third)).toEqual([
      {
        type: "applySetupProfile",
        profileId: "als-training",
        profile: monitorB8AlsTrainingProfile,
      },
    ]);
  });

  it("PR-09 accepts factory as the session default of monitor-b8", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", {
      type: "setDefaultSetupProfile",
      deviceId: "monitor-b8",
      profileId: "factory",
    });
    const third = await room.harness.joinDevice(room.session, THIRD_CLIENT_ID, "monitor-b8");

    await third.waitForCount("device:command", 1);
    expect(commandsOf(third)).toEqual([
      { type: "applySetupProfile", profileId: "factory", profile: monitorB8FactoryProfile },
    ]);
  });

  it("PR-09 refuses a profile MonitorB8 does not have, though another model has it", async () => {
    const room = await setup();

    expect(
      await command(room, { type: "setDeviceSetupProfile", profileId: "aed-training" }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: "monitor-b8",
        profileId: "aed-training",
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
  });
});
