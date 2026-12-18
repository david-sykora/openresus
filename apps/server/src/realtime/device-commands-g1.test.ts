import { afterEach, describe, expect, it } from "vitest";

import {
  ClientIdSchema,
  DeviceConditionsEnvelopeSchema,
  monitorG1AlsTrainingProfile,
  monitorG1FactoryProfile,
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
  readonly g1: TestClient;
  readonly g1Id: string;
  readonly otherG1: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession(["monitor-l15", "monitor-g1"]);
  const l15 = await harness.joinDevice(session, FIRST_CLIENT_ID, "monitor-l15");
  const g1 = await harness.joinDevice(session, SECOND_CLIENT_ID, "monitor-g1");
  const otherG1 = await harness.joinDevice(session, THIRD_CLIENT_ID, "monitor-g1");
  const instructor = await harness.joinInstructor(session);
  await instructor.roundTrip();
  return {
    harness,
    session,
    instructor,
    l15,
    g1,
    g1Id: deriveDeviceInstanceId(session.sessionId, SECOND_CLIENT_ID, "monitor-g1"),
    otherG1,
  };
}

function command(room: Room, fields: Record<string, unknown>): Promise<unknown> {
  return room.instructor.request("instructor:command", {
    deviceInstanceId: room.g1Id,
    ...fields,
  });
}

describe("the device commands that reach a MonitorG1 (G1-PLT-040)", () => {
  it("G1-PLT-040 G1-PLT-041 sends the two NIBP failure commands to that MonitorG1 only", async () => {
    const room = await setup();

    expect(await command(room, { type: "setNextNibpFailure", kind: "timeOut" })).toEqual({
      ok: true,
    });
    expect(await command(room, { type: "setNextNibpFailure", kind: null })).toEqual({ ok: true });
    expect(await command(room, { type: "failNibpNow", kind: "airLeak" })).toEqual({ ok: true });

    await room.g1.roundTrip();
    await room.l15.roundTrip();
    await room.otherG1.roundTrip();
    expect(commandsOf(room.g1)).toEqual([
      { type: "setNextNibpFailure", kind: "timeOut" },
      { type: "setNextNibpFailure", kind: null },
      { type: "failNibpNow", kind: "airLeak" },
    ]);
    expect(commandsOf(room.l15)).toEqual([]);
    expect(commandsOf(room.otherG1)).toEqual([]);
  });

  it("G1-PLT-040 G1-PWR-003 never sends a MonitorG1 an auxiliary-power or therapy-cable command", async () => {
    const room = await setup();

    await command(room, { type: "setAuxPower", on: true });
    await command(room, { type: "setTherapyCable", connected: false });

    await room.g1.roundTrip();
    expect(commandsOf(room.g1)).toEqual([]);
  });

  it("G1-PLT-040 G1-PWR-003 never sends a MonitorG1 the override of the next decision, only the MonitorL15", async () => {
    const room = await setup();

    await room.instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "shock",
    });

    expect(await room.l15.next("device:command")).toEqual({
      type: "setNextAnalysisOverride",
      decision: "shock",
    });
    await room.g1.roundTrip();
    await room.otherG1.roundTrip();
    expect(commandsOf(room.g1)).toEqual([]);
    expect(commandsOf(room.otherG1)).toEqual([]);
  });

  it("G1-PLT-040 G1-PLT-050 sends a MonitorG1 the NIBP failure the instructor set before it joined, nothing else", async () => {
    const room = await setup();
    await command(room, { type: "setAuxPower", on: true });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "motion" });
    await room.g1.roundTrip();
    const again = await room.harness.joinDevice(room.session, SECOND_CLIENT_ID, "monitor-g1");

    await again.waitForCount("device:command", 1);
    await again.roundTrip();
    expect(commandsOf(again)).toEqual([{ type: "setNextNibpFailure", kind: "motion" }]);
  });
});

describe("the conditions of a MonitorG1 (G1-PLT-050, G1-PWR-003)", () => {
  it.each([1, 2, 3])(
    "G1-PWR-003 refuses setBattery for a MonitorG1 with invalidPayload, whatever the well (%s)",
    async (well) => {
      const room = await setup();

      expect(await command(room, { type: "setBattery", well, levelPercent: 50 })).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
      await room.g1.roundTrip();
      expect(commandsOf(room.g1)).toEqual([]);
    },
  );

  it("G1-PLT-050 stores the NIBP failure and tells the instructors the conditions with that field only", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setNextNibpFailure", kind: "weakPulse" });

    const envelopes = await room.instructor.waitForCount("device:conditions", 3);
    expect(DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1))).toEqual({
      deviceInstanceId: room.g1Id,
      deviceId: "monitor-g1",
      conditions: { nextNibpFailure: "weakPulse" },
    });
  });

  it("G1-PLT-050 G1-PWR-003 keeps the MonitorG1 envelope free of mains, therapy cable and battery slots", async () => {
    const room = await setup();
    room.instructor.skipReceived("device:conditions");

    await command(room, { type: "setAuxPower", on: false });
    await command(room, { type: "setTherapyCable", connected: false });
    await command(room, { type: "setNextNibpFailure", kind: "weakPulse" });

    const envelopes = await room.instructor.waitForCount("device:conditions", 4);
    const last = DeviceConditionsEnvelopeSchema.parse(envelopes.at(-1));
    expect(last).toEqual({
      deviceInstanceId: room.g1Id,
      deviceId: "monitor-g1",
      conditions: { nextNibpFailure: "weakPulse" },
    });
    for (const envelope of envelopes) {
      expect(JSON.stringify(envelope)).not.toMatch(/mains|therapyCable|slot|well|auxPower/u);
    }
  });
});

describe("the setup profiles of a MonitorG1 (G1-SET-001)", () => {
  it("G1-SET-001 sends a MonitorG1 the als-training profile as a snapshot of its own model", async () => {
    const room = await setup();

    expect(
      await command(room, { type: "setDeviceSetupProfile", profileId: "als-training" }),
    ).toEqual({ ok: true });

    expect(await room.g1.next("device:command")).toEqual({
      type: "applySetupProfile",
      profileId: "als-training",
      profile: monitorG1AlsTrainingProfile,
    });
    await room.l15.roundTrip();
    expect(commandsOf(room.l15)).toEqual([]);
  });

  it("G1-SET-001 accepts als-training as the session default of monitor-g1 and applies it to a joining MonitorG1", async () => {
    const room = await setup();

    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: "monitor-g1",
        profileId: "als-training",
      }),
    ).toEqual({ ok: true });
    const joining = await room.harness.joinDevice(room.session, FOURTH_CLIENT_ID, "monitor-g1");

    await joining.waitForCount("device:command", 1);
    expect(commandsOf(joining)).toEqual([
      {
        type: "applySetupProfile",
        profileId: "als-training",
        profile: monitorG1AlsTrainingProfile,
      },
    ]);
  });

  it("G1-SET-001 accepts factory as the session default of monitor-g1", async () => {
    const room = await setup();
    await room.instructor.request("instructor:command", {
      type: "setDefaultSetupProfile",
      deviceId: "monitor-g1",
      profileId: "factory",
    });
    const joining = await room.harness.joinDevice(room.session, FOURTH_CLIENT_ID, "monitor-g1");

    await joining.waitForCount("device:command", 1);
    expect(commandsOf(joining)).toEqual([
      { type: "applySetupProfile", profileId: "factory", profile: monitorG1FactoryProfile },
    ]);
  });

  it("G1-SET-001 refuses a profile MonitorG1 does not have, though another model has it", async () => {
    const room = await setup();

    for (const profileId of ["aed-training", "alarm-training", "aed-passcode"]) {
      expect(await command(room, { type: "setDeviceSetupProfile", profileId })).toMatchObject({
        ok: false,
        error: "notFound",
      });
      expect(
        await room.instructor.request("instructor:command", {
          type: "setDefaultSetupProfile",
          deviceId: "monitor-g1",
          profileId,
        }),
      ).toMatchObject({ ok: false, error: "notFound" });
    }
  });
});
