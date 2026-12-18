import { afterEach, describe, expect, it } from "vitest";

import {
  ClientIdSchema,
  DeviceConditionsEnvelopeSchema,
  monitorD3AedTrainingProfile,
  monitorD3AlsTrainingProfile,
  monitorD3FactoryProfile,
} from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import { THIRD_CLIENT_ID, commandsOf } from "./device-command-fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import { FIRST_CLIENT_ID, SECOND_CLIENT_ID, startGatewayServer } from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

/** A fourth client id: the device that joins after the session default was set. */
const FOURTH_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000004");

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
  readonly d3: TestClient;
  readonly d3Id: string;
  readonly otherD3: TestClient;
  readonly otherD3Id: string;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-d3"]);
  const l15 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-l15");
  const d3 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-d3");
  const otherD3 = await harness.joinDevice(session, THIRD_CLIENT_ID, "monitor-d3");
  const instructor = await harness.joinInstructor(session);
  await instructor.roundTrip();
  return {
    harness,
    session,
    instructor,
    l15,
    d3,
    d3Id: deriveDeviceInstanceId(session.sessionId, SECOND_CLIENT_ID, "monitor-d3"),
    otherD3,
    otherD3Id: deriveDeviceInstanceId(session.sessionId, THIRD_CLIENT_ID, "monitor-d3"),
  };
}

function command(room: Room, fields: Record<string, unknown>, id = room.d3Id): Promise<unknown> {
  return room.instructor.request("instructor:command", { deviceInstanceId: id, ...fields });
}

describe("the device commands that reach a MonitorD3 (PR-06)", () => {
  it("PR-06 sends the battery, mains, pads cable and NIBP commands to that MonitorD3 only", async () => {
    const room = await setup();

    expect(await command(room, { type: "setBattery", well: 1, levelPercent: 42 })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "setAuxPower", on: true })).toEqual({ ok: true });
    expect(await command(room, { type: "setTherapyCable", connected: false })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "setNextNibpFailure", kind: "motion" })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "failNibpNow", kind: "airLeak" })).toEqual({ ok: true });

    await room.d3.roundTrip();
    await room.l15.roundTrip();
    await room.otherD3.roundTrip();
    expect(commandsOf(room.d3)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 42 },
      { type: "setAuxPower", on: true },
      { type: "setTherapyCable", connected: false },
      { type: "setNextNibpFailure", kind: "motion" },
      { type: "failNibpNow", kind: "airLeak" },
    ]);
    expect(commandsOf(room.l15)).toEqual([]);
    expect(commandsOf(room.otherD3)).toEqual([]);
  });

  it("PR-06 sends the override of the next decision to every MonitorD3 and the MonitorL15", async () => {
    const room = await setup();

    await room.instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });

    for (const device of [room.d3, room.otherD3, room.l15]) {
      expect(await device.next("device:command")).toEqual({
        type: "setNextAnalysisOverride",
        decision: "noShock",
      });
    }
  });

  it("PR-06 sends a MonitorD3 the conditions the instructor set before it joined", async () => {
    const room = await setup();
    await command(room, { type: "setBattery", well: 1, levelPercent: 7 });
    await command(room, { type: "setAuxPower", on: true });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "weakPulse" });
    await room.d3.roundTrip();
    const again = await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-d3");

    await again.waitForCount("device:command", 4);
    expect(commandsOf(again)).toEqual([
      { type: "setBattery", well: 1, levelPercent: 7 },
      { type: "setAuxPower", on: true },
      { type: "setTherapyCable", connected: false },
      { type: "setNextNibpFailure", kind: "weakPulse" },
    ]);
  });
});

describe("the conditions of a MonitorD3 (PR-07)", () => {
  it("PR-07 stores setBattery with well 1 as slot1 and tells the instructors the MonitorD3 conditions", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    expect(await command(room, { type: "setBattery", well: 1, levelPercent: 64 })).toEqual({
      ok: true,
    });

    const envelopes = await room.instructor.waitForCount("device:conditions", 3);
    expect(DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1))).toEqual({
      deviceInstanceId: room.d3Id,
      deviceId: "monitor-d3",
      conditions: { slot1: 64 },
    });
  });

  it("PR-07 stores an absent battery", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setBattery", well: 1, levelPercent: "absent" });

    const envelopes = await room.instructor.waitForCount("device:conditions", 3);
    expect(DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1))).toMatchObject({
      conditions: { slot1: "absent" },
    });
  });

  it.each([2, 3])("PR-07 refuses setBattery with well %s with invalidPayload", async (well) => {
    const room = await setup();

    expect(await command(room, { type: "setBattery", well, levelPercent: 50 })).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    await room.d3.roundTrip();
    expect(commandsOf(room.d3)).toEqual([]);
  });

  it("PR-07 stores mains, the pads cable and the NIBP failure for that instance only", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setAuxPower", on: true });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "motion" });

    const envelopes = await room.instructor.waitForCount("device:conditions", 5);
    const last = DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1));
    expect(last).toEqual({
      deviceInstanceId: room.d3Id,
      deviceId: "monitor-d3",
      conditions: { mains: true, therapyCable: false, nextNibpFailure: "motion" },
    });
    const otherEnvelopes = envelopes
      .map((envelope) => DeviceConditionsEnvelopeSchema.parse(envelope))
      .filter((envelope) => envelope.deviceInstanceId === room.otherD3Id);
    for (const envelope of otherEnvelopes) {
      expect(envelope.conditions).toEqual({});
    }
    for (const envelope of envelopes) {
      expect(JSON.stringify(envelope)).not.toMatch(/well|slot2|slot3|auxPower/u);
    }
  });

  it("PR-07 sets the pads cable of the other MonitorD3 without touching the first", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setTherapyCable", connected: false }, room.otherD3Id);

    const envelopes = await room.instructor.waitForCount("device:conditions", 3);
    expect(DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1))).toMatchObject({
      deviceInstanceId: room.otherD3Id,
      conditions: { therapyCable: false },
    });
    await room.d3.roundTrip();
    expect(commandsOf(room.d3)).toEqual([]);
  });
});

describe("the setup profiles of a MonitorD3 (PR-09)", () => {
  it("PR-09 D3-SET-052 sends a MonitorD3 the aed-training values as a snapshot of its own model", async () => {
    const room = await setup();

    expect(
      await command(room, { type: "setDeviceSetupProfile", profileId: "aed-training" }),
    ).toEqual({ ok: true });

    expect(await room.d3.next("device:command")).toEqual({
      type: "applySetupProfile",
      profileId: "aed-training",
      profile: monitorD3AedTrainingProfile,
    });
    await room.l15.roundTrip();
    expect(commandsOf(room.l15)).toEqual([]);
  });

  it("PR-09 D3-SET-004 D3-SET-051 accepts als-training as the session default of monitor-d3 and applies it to a joining MonitorD3", async () => {
    const room = await setup();

    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: "monitor-d3",
        profileId: "als-training",
      }),
    ).toEqual({ ok: true });
    const joining = await room.harness.joinDevice(room.session, FOURTH_CLIENT_ID, "monitor-d3");

    await joining.waitForCount("device:command", 1);
    expect(commandsOf(joining)).toEqual([
      {
        type: "applySetupProfile",
        profileId: "als-training",
        profile: monitorD3AlsTrainingProfile,
      },
    ]);
  });

  it("PR-09 accepts factory as the session default of monitor-d3", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", {
      type: "setDefaultSetupProfile",
      deviceId: "monitor-d3",
      profileId: "factory",
    });
    const joining = await room.harness.joinDevice(room.session, FOURTH_CLIENT_ID, "monitor-d3");

    await joining.waitForCount("device:command", 1);
    expect(commandsOf(joining)).toEqual([
      { type: "applySetupProfile", profileId: "factory", profile: monitorD3FactoryProfile },
    ]);
  });

  it("PR-09 refuses a profile MonitorD3 does not have, though another model has it", async () => {
    const room = await setup();

    for (const profileId of ["aed-passcode", "alarm-training"]) {
      expect(await command(room, { type: "setDeviceSetupProfile", profileId })).toMatchObject({
        ok: false,
        error: "notFound",
      });
      expect(
        await room.instructor.request("instructor:command", {
          type: "setDefaultSetupProfile",
          deviceId: "monitor-d3",
          profileId,
        }),
      ).toMatchObject({ ok: false, error: "notFound" });
    }
  });
});
