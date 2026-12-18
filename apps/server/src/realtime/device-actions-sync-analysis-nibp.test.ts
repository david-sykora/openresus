import { afterEach, describe, expect, it } from "vitest";

import { DeviceStatusEnvelopeSchema, EventLogEntrySchema } from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry } from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import { FIRST_CLIENT_ID, TEST_DEVICE_ID } from "./fixtures.test-support.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

const SYNC_ON = { type: "syncChanged", on: true, at: 7000 };
const ANALYSIS_STARTED = { type: "analysisStarted", at: 8000 };
const NIBP_FAILED = { type: "nibpFailed", kind: "weakPulse", at: 9000 };

const ACTIONS = [SYNC_ON, ANALYSIS_STARTED, NIBP_FAILED];

function logOf(harness: GatewayHarness, session: CreateSessionResponse): readonly EventLogEntry[] {
  return harness.storage.eventLog.listBySession(session.sessionId);
}

describe("the device actions syncChanged, analysisStarted, nibpFailed", () => {
  it.each(ACTIONS)("accepts $type from a MonitorL15 device", async (action) => {
    const room = await setupDeviceRoom(OPEN);

    expect(await room.first.request("device:action", action)).toEqual({ ok: true });
  });

  it("logs each action with the sending device and the payload of the action", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.harness.clock.advanceBy(1500);

    for (const action of ACTIONS) {
      await room.first.request("device:action", action);
    }

    const firstId = deriveDeviceInstanceId(room.session.sessionId, FIRST_CLIENT_ID, TEST_DEVICE_ID);
    expect(logOf(room.harness, room.session).slice(-4)).toEqual([
      {
        seq: 2,
        sessionTimeMs: 1500,
        source: "device",
        type: "syncChanged",
        deviceInstanceId: firstId,
        payload: { on: true, at: 7000 },
      },
      {
        seq: 3,
        sessionTimeMs: 1500,
        source: "device",
        type: "analysisStarted",
        deviceInstanceId: firstId,
        payload: { at: 8000 },
      },
      {
        seq: 4,
        sessionTimeMs: 1500,
        source: "device",
        type: "rhythmAnalysed",
        deviceInstanceId: firstId,
        payload: { source: "device", deviceInstanceId: firstId },
      },
      {
        seq: 5,
        sessionTimeMs: 1500,
        source: "device",
        type: "nibpFailed",
        deviceInstanceId: firstId,
        payload: { kind: "weakPulse", at: 9000 },
      },
    ]);
  });

  it("broadcasts each action to the instructors as a logged device entry and to no device", async () => {
    const room = await setupDeviceRoom(OPEN);

    for (const action of ACTIONS) {
      await room.first.request("device:action", action);
    }

    const logged = (await room.instructor.waitForCount("event:logged", 4)).map((payload) =>
      EventLogEntrySchema.parse(payload),
    );
    expect(logged.map((entry) => [entry.source, entry.type])).toEqual([
      ["device", "syncChanged"],
      ["device", "analysisStarted"],
      ["device", "rhythmAnalysed"],
      ["device", "nibpFailed"],
    ]);
    await room.first.roundTrip();
    await room.second.roundTrip();
    expect(room.first.payloads("event:logged")).toEqual([]);
    expect(room.second.payloads("event:logged")).toEqual([]);
  });

  it("logs an action that is sent again once", async () => {
    const room = await setupDeviceRoom(OPEN);

    await room.first.request("device:action", SYNC_ON);
    await room.first.request("device:action", SYNC_ON);

    expect(
      logOf(room.harness, room.session).filter((entry) => entry.type === "syncChanged"),
    ).toHaveLength(1);
  });

  it("changes nothing about the patient", async () => {
    const room = await setupDeviceRoom(OPEN);
    const before = room.harness.storage.eventLog.listBySession(room.session.sessionId).length;

    for (const action of ACTIONS) {
      await room.first.request("device:action", action);
    }
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    await room.first.roundTrip();

    expect(room.first.payloads("patient:snapshot")).toEqual([]);
    expect(logOf(room.harness, room.session)).toHaveLength(before + 4);
  });

  it.each(ACTIONS)("refuses $type from an instructor with unauthorized", async (action) => {
    const room = await setupDeviceRoom(OPEN);
    const before = logOf(room.harness, room.session).length;

    expect(await room.instructor.request("device:action", action)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });

    expect(logOf(room.harness, room.session)).toHaveLength(before);
  });

  it.each([
    ["syncChanged without on", { type: "syncChanged", at: 1 }],
    ["syncChanged with on that is not a boolean", { type: "syncChanged", on: "yes", at: 1 }],
    ["syncChanged without at", { type: "syncChanged", on: true }],
    ["analysisStarted with an unknown field", { type: "analysisStarted", at: 1, restarted: true }],
    ["analysisStarted with a negative time", { type: "analysisStarted", at: -1 }],
    ["nibpFailed with kind null", { type: "nibpFailed", kind: null, at: 1 }],
    ["nibpFailed without kind", { type: "nibpFailed", at: 1 }],
    ["nibpFailed with an unknown kind", { type: "nibpFailed", kind: "automatic", at: 1 }],
  ])("refuses %s with invalidPayload and logs nothing", async (_label, action) => {
    const room = await setupDeviceRoom(OPEN);
    const before = logOf(room.harness, room.session).length;

    expect(await room.first.request("device:action", action)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });

    expect(logOf(room.harness, room.session)).toHaveLength(before);
  });

  it("refuses pacingCaptureChanged from a device: only the server writes it", async () => {
    const room = await setupDeviceRoom(OPEN);

    const result = await room.first.request("device:action", {
      type: "pacingCaptureChanged",
      deviceInstanceId: room.firstId,
      captured: true,
      mechanical: true,
      at: 1,
    });

    expect(result).toMatchObject({ ok: false, error: "invalidPayload" });
  });
});

async function statusRoom(): Promise<DeviceRoom> {
  return setupDeviceRoom(OPEN);
}

function extendedStatus(room: DeviceRoom): object {
  return {
    deviceInstanceId: room.firstId,
    deviceId: TEST_DEVICE_ID,
    status: {
      powered: true,
      setupProfileId: "factory",
      mode: "manual",
      syncOn: true,
      pacer: { on: true, rateBpm: 80, currentMa: 60, mode: "demand", paused: false },
      nibp: { measuring: true, intervalMin: 5 },
    },
  };
}

describe("the extended MonitorL15 status", () => {
  it("relays the extended status to the instructors unchanged", async () => {
    const room = await statusRoom();
    const envelope = extendedStatus(room);

    expect(await room.first.request("device:status", envelope)).toEqual({ ok: true });

    expect(DeviceStatusEnvelopeSchema.parse(await room.instructor.next("device:status"))).toEqual(
      envelope,
    );
    await room.second.roundTrip();
    expect(room.second.payloads("device:status")).toEqual([]);
  });

  it("relays a status with an interval of Off and without the new fields", async () => {
    const room = await statusRoom();
    const off = {
      deviceInstanceId: room.firstId,
      deviceId: TEST_DEVICE_ID,
      status: { powered: false, setupProfileId: "factory" },
    };
    const noInterval = {
      deviceInstanceId: room.firstId,
      deviceId: TEST_DEVICE_ID,
      status: {
        powered: true,
        setupProfileId: "factory",
        nibp: { measuring: false, intervalMin: null },
      },
    };

    expect(await room.first.request("device:status", noInterval)).toEqual({ ok: true });
    expect(await room.first.request("device:status", off)).toEqual({ ok: true });

    expect(await room.instructor.next("device:status")).toEqual(noInterval);
    expect(await room.instructor.next("device:status")).toEqual(off);
  });

  it("gives a joining instructor the last extended status", async () => {
    const room = await statusRoom();
    const envelope = extendedStatus(room);
    await room.first.request("device:status", envelope);

    const late = await room.harness.joinInstructor(room.session);
    await late.waitForCount("device:status", 1);

    expect(late.payloads("device:status")).toEqual([envelope]);
  });

  it.each([
    ["an interval of 4 minutes", { nibp: { measuring: false, intervalMin: 4 } }],
    [
      "a pacing rate of 39 ppm",
      { pacer: { on: true, rateBpm: 39, currentMa: 0, mode: "demand", paused: false } },
    ],
    ["a syncOn that is not a boolean", { syncOn: 1 }],
    ["an unknown field", { nibp: { measuring: false, intervalMin: 5, armed: true } }],
  ])("refuses a status with %s with invalidPayload", async (_label, extra) => {
    const room = await statusRoom();
    const envelope = {
      deviceInstanceId: room.firstId,
      deviceId: TEST_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory", ...extra },
    };

    expect(await room.first.request("device:status", envelope)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });

    await room.instructor.roundTrip();
    expect(room.instructor.payloads("device:status")).toEqual([]);
  });

  it("refuses the status of a device from an instructor", async () => {
    const room = await statusRoom();

    expect(await room.instructor.request("device:status", extendedStatus(room))).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
  });
});
