import { afterEach, describe, expect, it } from "vitest";

import { ClientIdSchema, DEVICE_REMOVED_MESSAGE, SessionStateSchema } from "@openresus/protocol";
import type {
  DeviceInstanceId,
  PatientSnapshot,
  SessionJoinAckResult,
  SessionState,
} from "@openresus/protocol";

import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  FIRST_CLIENT_ID,
  TEST_DEVICE_ID,
  deviceJoin,
  instructorJoin,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];
const FOURTH_CLIENT_ID = ClientIdSchema.parse("00000003-0000-4000-8000-000000000004");
const UNKNOWN_INSTANCE = "00000003-0000-4000-8000-0000000000ff";

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

function lastState(client: TestClient): SessionState {
  return SessionStateSchema.parse(client.payloads("session:state").at(-1));
}

function ids(state: SessionState): readonly string[] {
  return state.devices.map((device) => device.deviceInstanceId);
}

function labelOf(state: SessionState, instanceId: DeviceInstanceId): string | null | undefined {
  return state.devices.find((device) => device.deviceInstanceId === instanceId)?.label;
}

function loggedTypes(room: DeviceRoom): readonly string[] {
  return room.harness.storage.eventLog.listBySession(room.session.sessionId).map((e) => e.type);
}

function snapshotOf(result: SessionJoinAckResult): PatientSnapshot {
  if (!result.ok) {
    throw new Error("the join was refused");
  }
  return result.snapshot;
}

function command(client: TestClient, payload: object): Promise<unknown> {
  return client.request("instructor:command", payload);
}

describe("device label", () => {
  it("a new device has no label in session:state", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    expect(lastState(room.instructor).devices.map((device) => device.label)).toEqual([null, null]);
  });

  it("setDeviceLabel stores the label, logs it and broadcasts the state to everybody", async () => {
    const room = await setupDeviceRoom(OPEN);
    const answer = await command(room.instructor, {
      type: "setDeviceLabel",
      deviceInstanceId: room.firstId,
      label: "Bed 2",
    });
    expect(answer).toEqual({ ok: true });
    await room.first.roundTrip();
    await room.second.roundTrip();
    for (const client of [room.instructor, room.first, room.second]) {
      const state = lastState(client);
      expect(labelOf(state, room.firstId)).toBe("Bed 2");
      expect(labelOf(state, room.secondId)).toBeNull();
    }
    expect(
      room.harness.storage.sessionDevices.findByInstance(room.session.sessionId, room.firstId)
        ?.label,
    ).toBe("Bed 2");
    const entry = room.harness.storage.eventLog
      .listBySession(room.session.sessionId)
      .find((candidate) => candidate.type === "setDeviceLabel");
    expect(entry).toMatchObject({
      source: "instructor",
      payload: { deviceInstanceId: room.firstId, label: "Bed 2" },
    });
  });

  it("trims the label before it is stored", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, {
      type: "setDeviceLabel",
      deviceInstanceId: room.firstId,
      label: "  Bed 3  ",
    });
    await room.instructor.roundTrip();
    expect(labelOf(lastState(room.instructor), room.firstId)).toBe("Bed 3");
  });

  it.each([
    ["", "empty"],
    ["   ", "only white space"],
    ["x".repeat(41), "41 characters"],
  ])("refuses the label %j (%s) as invalid and changes nothing", async (label) => {
    const room = await setupDeviceRoom(OPEN);
    const answer = await command(room.instructor, {
      type: "setDeviceLabel",
      deviceInstanceId: room.firstId,
      label,
    });
    expect(answer).toMatchObject({ ok: false, error: "invalidPayload" });
    expect(loggedTypes(room)).not.toContain("setDeviceLabel");
  });

  it("accepts a label of 40 characters", async () => {
    const room = await setupDeviceRoom(OPEN);
    const label = "x".repeat(40);
    expect(
      await command(room.instructor, {
        type: "setDeviceLabel",
        deviceInstanceId: room.firstId,
        label,
      }),
    ).toEqual({ ok: true });
  });

  it("refuses an unknown instance with notFound and logs nothing", async () => {
    const room = await setupDeviceRoom(OPEN);
    const answer = await command(room.instructor, {
      type: "setDeviceLabel",
      deviceInstanceId: UNKNOWN_INSTANCE,
      label: "x",
    });
    expect(answer).toMatchObject({ ok: false, error: "notFound" });
    expect(loggedTypes(room)).not.toContain("setDeviceLabel");
  });

  it("keeps the label when the device joins again", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, {
      type: "setDeviceLabel",
      deviceInstanceId: room.firstId,
      label: "Bed 2",
    });
    room.first.close();
    await room.first.closed();
    await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await room.instructor.waitForCount("session:state", 4);
    await room.instructor.roundTrip();
    expect(labelOf(lastState(room.instructor), room.firstId)).toBe("Bed 2");
  });

  it("keeps the label across a server restart", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, {
      type: "setDeviceLabel",
      deviceInstanceId: room.firstId,
      label: "Bed 2",
    });
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({ storage: room.harness.storage });
    OPEN.push(after);
    const instructor = await after.joinInstructor(room.session);
    await instructor.roundTrip();
    expect(labelOf(lastState(instructor), room.firstId)).toBe("Bed 2");
  });

  it("a device cannot set a label", async () => {
    const room = await setupDeviceRoom(OPEN);
    const answer = await command(room.first, {
      type: "setDeviceLabel",
      deviceInstanceId: room.firstId,
      label: "x",
    });
    expect(answer).toMatchObject({ ok: false, error: "unauthorized" });
  });
});

describe("removing a device", () => {
  it("removes the device: answer, closed sockets, state without it, stored mark", async () => {
    const room = await setupDeviceRoom(OPEN);
    const answer = await command(room.instructor, {
      type: "removeDevice",
      deviceInstanceId: room.firstId,
    });
    expect(answer).toEqual({ ok: true });
    expect(await room.first.closed()).toBe("io server disconnect");
    await room.instructor.roundTrip();
    await room.second.roundTrip();
    for (const client of [room.instructor, room.second]) {
      expect(ids(lastState(client))).toEqual([room.secondId]);
    }
    const stored = room.harness.storage.sessionDevices.findByInstance(
      room.session.sessionId,
      room.firstId,
    );
    expect(stored?.removedAt).not.toBeNull();
    expect(stored?.connected).toBe(false);
    expect(loggedTypes(room)).toContain("removeDevice");
  });

  it("tells the removed instance with device:removed before it closes the socket", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    expect(await room.first.closed()).toBe("io server disconnect");
    // The transport delivers in order: a notice that is there after the close arrived before it.
    expect(room.first.payloads("device:removed")).toEqual([{ deviceInstanceId: room.firstId }]);
  });

  it("device:removed goes to the removed instance only", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    await room.first.closed();
    await room.instructor.roundTrip();
    await room.second.roundTrip();
    expect(room.instructor.payloads("device:removed")).toEqual([]);
    expect(room.second.payloads("device:removed")).toEqual([]);
  });

  it("sends device:removed to every socket of the instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    const sameTab = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    await sameTab.closed();
    expect(sameTab.payloads("device:removed")).toEqual([{ deviceInstanceId: room.firstId }]);
  });

  it("sends no device:removed when the removal is refused", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: UNKNOWN_INSTANCE });
    await command(room.second, { type: "removeDevice", deviceInstanceId: room.firstId });
    await room.first.roundTrip();
    expect(room.first.payloads("device:removed")).toEqual([]);
  });

  it("closes every socket of the instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    const sameTab = await room.harness.joinDevice(room.session, FIRST_CLIENT_ID);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    await sameTab.closed();
    await room.first.closed();
    await room.second.roundTrip();
    expect(room.second.socket.connected).toBe(true);
  });

  it("refuses a later join with the same client id with conflict and the removal message", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    await room.first.closed();
    const again = await room.harness.connect();
    expect(await again.join(deviceJoin(room.session, FIRST_CLIENT_ID))).toEqual({
      ok: false,
      error: "conflict",
      message: DEVICE_REMOVED_MESSAGE,
    });
    expect(ids(lastState(room.instructor))).toEqual([room.secondId]);
  });

  it("still refuses the join after a server restart", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    await room.harness.app.close();
    DATABASES.push(room.harness.storage);
    const after = await startGatewayServer({ storage: room.harness.storage });
    OPEN.push(after);
    const again = await after.connect();
    expect(await again.join(deviceJoin(room.session, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "conflict",
      message: DEVICE_REMOVED_MESSAGE,
    });
  });

  it("lets another tab join as a new instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    const other = await room.harness.joinDevice(room.session, FOURTH_CLIENT_ID);
    await other.roundTrip();
    const fourth = deriveDeviceInstanceId(room.session.sessionId, FOURTH_CLIENT_ID, TEST_DEVICE_ID);
    expect(ids(lastState(room.instructor))).toEqual([room.secondId, fourth]);
    expect(fourth).not.toBe(room.firstId);
  });

  it("refuses to remove an unknown instance with notFound", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(
      await command(room.instructor, { type: "removeDevice", deviceInstanceId: UNKNOWN_INSTANCE }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(loggedTypes(room)).not.toContain("removeDevice");
  });

  it("refuses to remove a removed instance with notFound, logged once", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    expect(
      await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(loggedTypes(room).filter((type) => type === "removeDevice")).toHaveLength(1);
  });

  it.each([
    ["setDeviceLabel", { label: "x" }],
    ["setBattery", { well: 1, levelPercent: 50 }],
    ["setAuxPower", { on: true }],
    ["setTherapyCable", { connected: false }],
  ])("refuses %s for a removed instance with notFound", async (type, fields) => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    const before = loggedTypes(room).length;
    expect(
      await command(room.instructor, { type, deviceInstanceId: room.firstId, ...fields }),
    ).toMatchObject({ ok: false, error: "notFound" });
    expect(loggedTypes(room)).toHaveLength(before);
  });

  it("drops the kept conditions and status of the instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, {
      type: "setAuxPower",
      deviceInstanceId: room.firstId,
      on: true,
    });
    await room.first.request("device:status", {
      deviceInstanceId: room.firstId,
      deviceId: TEST_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory" },
    });
    await room.second.request("device:status", {
      deviceInstanceId: room.secondId,
      deviceId: TEST_DEVICE_ID,
      status: { powered: false, setupProfileId: "factory" },
    });
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    const late = await room.harness.joinInstructor(room.session);
    await late.roundTrip();
    expect(late.payloads("device:status")).toEqual([
      {
        deviceInstanceId: room.secondId,
        deviceId: TEST_DEVICE_ID,
        status: { powered: false, setupProfileId: "factory" },
      },
    ]);
    expect(late.payloads("device:conditions")).toEqual([
      { deviceInstanceId: room.secondId, deviceId: TEST_DEVICE_ID, conditions: {} },
    ]);
  });

  it("does not change the patient", async () => {
    const room = await setupDeviceRoom(OPEN);
    const before = await (await room.harness.connect()).join(instructorJoin(room.session));
    await command(room.instructor, { type: "removeDevice", deviceInstanceId: room.firstId });
    const after = await (await room.harness.connect()).join(instructorJoin(room.session));
    expect(snapshotOf(after)).toEqual(snapshotOf(before));
  });

  it("a device cannot remove a device", async () => {
    const room = await setupDeviceRoom(OPEN);
    expect(
      await command(room.second, { type: "removeDevice", deviceInstanceId: room.firstId }),
    ).toMatchObject({ ok: false, error: "unauthorized" });
    expect(room.first.socket.connected).toBe(true);
  });

  it("frees the place of the removed device", async () => {
    const harness = await startGatewayServer({ config: { maxDevicesPerSession: 1 } });
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    const first = deriveDeviceInstanceId(session.sessionId, FIRST_CLIENT_ID, TEST_DEVICE_ID);
    const full = await harness.connect();
    expect(await full.join(deviceJoin(session, FOURTH_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "conflict",
    });
    await command(instructor, { type: "removeDevice", deviceInstanceId: first });
    await device.closed();
    const next = await harness.connect();
    expect(await next.join(deviceJoin(session, FOURTH_CLIENT_ID))).toMatchObject({ ok: true });
  });
});
