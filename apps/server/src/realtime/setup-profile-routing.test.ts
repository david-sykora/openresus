import { afterEach, describe, expect, it } from "vitest";

import {
  DeviceInstanceIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  SessionStateSchema,
  SetupProfileIdSchema,
  customSetupProfileId,
  monitorL15AedTrainingProfile,
  monitorL15FactoryProfile,
} from "@openresus/protocol";
import type { SetupProfileId, SetupProfileSnapshot } from "@openresus/protocol";

import { FIXTURE_DEVICE_ID } from "../fixture-device-id.test-support.js";
import {
  THIRD_CLIENT_ID,
  commandsOf,
  setupDeviceRoom,
} from "./device-command-fixtures.test-support.js";
import { deviceJoin } from "./fixtures.test-support.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const AED_TRAINING = SetupProfileIdSchema.parse("aed-training");
const UNKNOWN_INSTANCE = DeviceInstanceIdSchema.parse("223e4567-e89b-42d3-a456-426614174001");
const MISSING_PROFILE = SetupProfileIdSchema.parse("missing-profile");
const CUSTOM_ID = customSetupProfileId("00000010-0000-4000-8000-000000000001");

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

function factorySnapshot(
  profileId: SetupProfileId = FACTORY_SETUP_PROFILE_ID,
): SetupProfileSnapshot {
  return { profileId, profile: monitorL15FactoryProfile };
}

function lastState(room: DeviceRoom): ReturnType<typeof SessionStateSchema.parse> {
  return SessionStateSchema.parse(room.instructor.payloads("session:state").at(-1));
}

describe("setDeviceSetupProfile routing", () => {
  it("sends applySetupProfile to the named instance only and stores a snapshot", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDeviceSetupProfile",
        deviceInstanceId: room.firstId,
        profileId: FACTORY_SETUP_PROFILE_ID,
      }),
    ).toEqual({ ok: true });
    expect(await room.first.next("device:command")).toEqual({
      type: "applySetupProfile",
      ...factorySnapshot(),
    });
    await room.second.roundTrip();
    await room.instructor.roundTrip();
    expect(commandsOf(room.second)).toEqual([]);
    expect(room.instructor.payloads("device:command")).toEqual([]);
    expect(
      room.harness.storage.sessionDevices.findByInstance(room.session.sessionId, room.firstId)
        ?.setupProfile,
    ).toEqual(factorySnapshot());
    expect(
      lastState(room).devices.find((device) => device.deviceInstanceId === room.firstId),
    ).toEqual(expect.objectContaining({ setupProfileId: FACTORY_SETUP_PROFILE_ID }));
  });

  it("L15-SET-210 keeps the stored snapshot when the custom profile is edited later", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.harness.storage.setupProfiles.create({
      id: CUSTOM_ID,
      sessionId: room.session.sessionId,
      deviceId: FIXTURE_DEVICE_ID,
      name: "Evening course",
      baseProfileId: FACTORY_SETUP_PROFILE_ID,
      profile: monitorL15FactoryProfile,
    });
    await room.instructor.request("instructor:command", {
      type: "setDeviceSetupProfile",
      deviceInstanceId: room.firstId,
      profileId: CUSTOM_ID,
    });
    expect(await room.first.next("device:command")).toMatchObject({
      type: "applySetupProfile",
      profileId: CUSTOM_ID,
      profile: monitorL15FactoryProfile,
    });
    room.harness.storage.setupProfiles.update(room.session.sessionId, CUSTOM_ID, {
      profile: monitorL15AedTrainingProfile,
    });
    expect(
      room.harness.storage.sessionDevices.findByInstance(room.session.sessionId, room.firstId)
        ?.setupProfile,
    ).toEqual({ profileId: CUSTOM_ID, profile: monitorL15FactoryProfile });
  });

  it("L15-SET-210 refuses a custom profile of another session for a device and as the default", async () => {
    const room = await setupDeviceRoom(OPEN);
    const other = await room.harness.createSession();
    room.harness.storage.setupProfiles.create({
      id: CUSTOM_ID,
      sessionId: other.sessionId,
      deviceId: FIXTURE_DEVICE_ID,
      name: "Other session",
      baseProfileId: FACTORY_SETUP_PROFILE_ID,
      profile: monitorL15FactoryProfile,
    });

    expect(
      await room.instructor.request("instructor:command", {
        type: "setDeviceSetupProfile",
        deviceInstanceId: room.firstId,
        profileId: CUSTOM_ID,
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: FIXTURE_DEVICE_ID,
        profileId: CUSTOM_ID,
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
    await room.first.roundTrip();
    expect(commandsOf(room.first)).toEqual([]);
  });

  it("refuses an unknown device and an unknown profile with notFound", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDeviceSetupProfile",
        deviceInstanceId: UNKNOWN_INSTANCE,
        profileId: FACTORY_SETUP_PROFILE_ID,
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDeviceSetupProfile",
        deviceInstanceId: room.firstId,
        profileId: MISSING_PROFILE,
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
    await room.first.roundTrip();
    expect(commandsOf(room.first)).toEqual([]);
  });
});

describe("setDefaultSetupProfile and join", () => {
  it("stores the session default and broadcasts it on session:state", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: FIXTURE_DEVICE_ID,
        profileId: FACTORY_SETUP_PROFILE_ID,
      }),
    ).toEqual({ ok: true });
    await room.instructor.roundTrip();
    expect(lastState(room).defaultSetupProfiles).toEqual({
      [FIXTURE_DEVICE_ID]: FACTORY_SETUP_PROFILE_ID,
    });
    expect(
      room.harness.storage.sessions.findById(room.session.sessionId)?.defaultSetupProfiles,
    ).toEqual({ [FIXTURE_DEVICE_ID]: FACTORY_SETUP_PROFILE_ID });
  });

  it("applies the session default to a joining instance that has no profile", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.request("instructor:command", {
      type: "setDefaultSetupProfile",
      deviceId: FIXTURE_DEVICE_ID,
      profileId: FACTORY_SETUP_PROFILE_ID,
    });
    const late = await room.harness.connect();
    const events: string[] = [];
    late.socket.onAny((event: string) => events.push(event));
    await late.join(deviceJoin(room.session, THIRD_CLIENT_ID));
    await late.waitForCount("device:command", 1);
    expect(events.slice(0, 1)).toEqual(["device:command"]);
    expect(commandsOf(late)).toEqual([{ type: "applySetupProfile", ...factorySnapshot() }]);
  });

  it("does not replace a joining instance that already has a profile", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.request("instructor:command", {
      type: "setDeviceSetupProfile",
      deviceInstanceId: room.firstId,
      profileId: AED_TRAINING,
    });
    await room.first.next("device:command");
    await room.instructor.request("instructor:command", {
      type: "setDefaultSetupProfile",
      deviceId: FIXTURE_DEVICE_ID,
      profileId: FACTORY_SETUP_PROFILE_ID,
    });
    room.first.close();
    await room.first.closed();
    const again = await room.harness.joinDevice(room.session);
    await again.waitForCount("device:command", 1);
    expect(commandsOf(again)).toEqual([
      {
        type: "applySetupProfile",
        profileId: AED_TRAINING,
        profile: monitorL15AedTrainingProfile,
      },
    ]);
  });

  it("refuses an unknown profile with notFound", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(
      await room.instructor.request("instructor:command", {
        type: "setDefaultSetupProfile",
        deviceId: FIXTURE_DEVICE_ID,
        profileId: MISSING_PROFILE,
      }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(
      room.harness.storage.sessions.findById(room.session.sessionId)?.defaultSetupProfiles,
    ).toEqual({});
  });
});

describe("replay after a device join", () => {
  it("sends applySetupProfile first, then the kept conditions", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.request("instructor:command", {
      type: "setDeviceSetupProfile",
      deviceInstanceId: room.firstId,
      profileId: FACTORY_SETUP_PROFILE_ID,
    });
    await room.instructor.request("instructor:command", {
      type: "setAuxPower",
      deviceInstanceId: room.firstId,
      on: true,
    });
    await room.first.waitForCount("device:command", 2);
    room.first.close();
    await room.first.closed();
    const again = await room.harness.joinDevice(room.session);
    await again.waitForCount("device:command", 2);
    expect(commandsOf(again)).toEqual([
      { type: "applySetupProfile", ...factorySnapshot() },
      { type: "setAuxPower", on: true },
    ]);
  });
});
