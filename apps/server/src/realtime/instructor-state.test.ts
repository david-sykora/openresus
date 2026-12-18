import { afterEach, describe, expect, it } from "vitest";

import {
  DeviceConditionsEnvelopeSchema,
  PatientTrendsSchema,
  SessionStateSchema,
} from "@openresus/protocol";
import type { SessionState } from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { setupDeviceRoom } from "./device-command-fixtures.test-support.js";
import { TEST_DEVICE_ID, instructorJoin, startGatewayServer } from "./fixtures.test-support.js";

import type { DeviceRoom } from "./device-command-fixtures.test-support.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

function command(client: TestClient, payload: object): Promise<unknown> {
  return client.request("instructor:command", payload);
}

function lastState(client: TestClient): SessionState {
  return SessionStateSchema.parse(client.payloads("session:state").at(-1));
}

function statusOf(room: DeviceRoom, which: "first" | "second", powered: boolean): object {
  return {
    deviceInstanceId: which === "first" ? room.firstId : room.secondId,
    deviceId: TEST_DEVICE_ID,
    status: { powered, setupProfileId: "factory" },
  };
}

/** An instructor that recorded the order of the events it received. */
interface RecordingInstructor {
  readonly client: TestClient;
  readonly order: string[];
}

/** Joins an instructor and records the order of the events it receives. */
async function joinRecording(room: DeviceRoom): Promise<RecordingInstructor> {
  const client = await room.harness.connect();
  const order: string[] = [];
  client.socket.onAny((event: string) => order.push(event));
  const result = await client.join({
    ...instructorJoin(room.session),
  });
  expect(result.ok).toBe(true);
  await client.roundTrip();
  return { client, order };
}

describe("last device status for instructors", () => {
  it("sends a joining instructor the kept status of every device after session:state", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:status", statusOf(room, "first", true));
    await room.second.request("device:status", statusOf(room, "second", false));
    const { client, order } = await joinRecording(room);
    expect(client.payloads("device:status")).toEqual([
      statusOf(room, "first", true),
      statusOf(room, "second", false),
    ]);
    expect(order.indexOf("session:state")).toBeLessThan(order.indexOf("device:status"));
  });

  it("keeps only the last accepted envelope of an instance", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:status", statusOf(room, "first", true));
    await room.first.request("device:status", statusOf(room, "first", false));
    const { client } = await joinRecording(room);
    expect(client.payloads("device:status")).toEqual([statusOf(room, "first", false)]);
  });

  it("does not keep a refused envelope", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:status", statusOf(room, "first", true));
    const refused = await room.first.request("device:status", statusOf(room, "second", true));
    expect(refused).toMatchObject({ ok: false, error: "unauthorized" });
    const { client } = await joinRecording(room);
    expect(client.payloads("device:status")).toEqual([statusOf(room, "first", true)]);
  });

  it("sends nothing when no device reported", async () => {
    const room = await setupDeviceRoom(OPEN);
    const { client } = await joinRecording(room);
    expect(client.payloads("device:status")).toEqual([]);
  });

  it("does not send the kept statuses to a joining device", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:status", statusOf(room, "first", true));
    const late = await room.harness.joinDevice(room.session);
    await late.roundTrip();
    expect(late.payloads("device:status")).toEqual([]);
  });

  it("does not keep statuses of a session that ended", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.first.request("device:status", statusOf(room, "first", true));
    await command(room.instructor, { type: "endSession" });
    await room.instructor.closed();
    const again = await room.harness.connect();
    expect(await again.join(instructorJoin(room.session))).toMatchObject({
      ok: false,
      error: "sessionEnded",
    });
    expect(again.payloads("device:status")).toEqual([]);
  });
});

describe("device conditions for instructors", () => {
  it("sends the instructors the conditions after each accepted condition command", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.instructor.skipReceived("device:conditions");
    await command(room.instructor, {
      type: "setBattery",
      deviceInstanceId: room.firstId,
      well: 2,
      levelPercent: 40,
    });
    await command(room.instructor, {
      type: "setAuxPower",
      deviceInstanceId: room.firstId,
      on: true,
    });
    await command(room.instructor, {
      type: "setTherapyCable",
      deviceInstanceId: room.firstId,
      connected: false,
    });
    await command(room.instructor, {
      type: "setBattery",
      deviceInstanceId: room.firstId,
      well: 1,
      levelPercent: "absent",
    });
    const sent = (await room.instructor.waitForCount("device:conditions", 6)).slice(2);
    expect(sent.map((payload) => DeviceConditionsEnvelopeSchema.parse(payload))).toEqual([
      { deviceInstanceId: room.firstId, deviceId: TEST_DEVICE_ID, conditions: { well2: 40 } },
      {
        deviceInstanceId: room.firstId,
        deviceId: TEST_DEVICE_ID,
        conditions: { well2: 40, auxPower: true },
      },
      {
        deviceInstanceId: room.firstId,
        deviceId: TEST_DEVICE_ID,
        conditions: { well2: 40, auxPower: true, therapyCable: false },
      },
      {
        deviceInstanceId: room.firstId,
        deviceId: TEST_DEVICE_ID,
        conditions: { well1: "absent", well2: 40, auxPower: true, therapyCable: false },
      },
    ]);
  });

  it("builds the envelope from the stored conditions view, whatever order the wells were set in", async () => {
    const room = await setupDeviceRoom(OPEN);
    room.instructor.skipReceived("device:conditions");
    await command(room.instructor, {
      type: "setBattery",
      deviceInstanceId: room.firstId,
      well: 2,
      levelPercent: 0,
    });
    await command(room.instructor, {
      type: "setBattery",
      deviceInstanceId: room.firstId,
      well: 1,
      levelPercent: 100,
    });
    await command(room.instructor, {
      type: "setNextNibpFailure",
      deviceInstanceId: room.firstId,
      kind: "motion",
    });
    const sent = (await room.instructor.waitForCount("device:conditions", 5)).slice(2);
    expect(DeviceConditionsEnvelopeSchema.parse(sent.at(-1))).toEqual({
      deviceInstanceId: room.firstId,
      deviceId: TEST_DEVICE_ID,
      conditions: { well1: 100, well2: 0, nextNibpFailure: "motion" },
    });
  });

  it("sends the conditions of every instructor, never to a device", async () => {
    const room = await setupDeviceRoom(OPEN);
    const other = await room.harness.joinInstructor(room.session);
    await command(room.instructor, {
      type: "setAuxPower",
      deviceInstanceId: room.secondId,
      on: false,
    });
    await other.waitForCount("device:conditions", 3);
    await room.first.roundTrip();
    await room.second.roundTrip();
    expect(room.first.payloads("device:conditions")).toEqual([]);
    expect(room.second.payloads("device:conditions")).toEqual([]);
  });

  it("sends nothing for a refused condition command", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    const before = room.instructor.payloads("device:conditions").length;
    await command(room.instructor, {
      type: "setBattery",
      deviceInstanceId: room.firstId,
      well: 1,
      levelPercent: 101,
    });
    await command(room.instructor, {
      type: "setAuxPower",
      deviceInstanceId: "00000003-0000-4000-8000-0000000000ff",
      on: true,
    });
    await room.instructor.roundTrip();
    expect(room.instructor.payloads("device:conditions")).toHaveLength(before);
  });

  it("sends a joining instructor the conditions of every instance, empty for an unset one", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, {
      type: "setTherapyCable",
      deviceInstanceId: room.secondId,
      connected: false,
    });
    const { client } = await joinRecording(room);
    expect(
      client
        .payloads("device:conditions")
        .map((payload) => DeviceConditionsEnvelopeSchema.parse(payload)),
    ).toEqual([
      { deviceInstanceId: room.firstId, deviceId: TEST_DEVICE_ID, conditions: {} },
      {
        deviceInstanceId: room.secondId,
        deviceId: TEST_DEVICE_ID,
        conditions: { therapyCable: false },
      },
    ]);
  });
});

describe("pending override in the session state", () => {
  it("is auto when nothing was set", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    expect(lastState(room.instructor).nextAnalysisOverride).toBe("auto");
  });

  it("follows setNextAnalysisOverride and goes back to auto after analysisDecided", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "setNextAnalysisOverride", decision: "shock" });
    await room.second.roundTrip();
    expect(lastState(room.instructor).nextAnalysisOverride).toBe("shock");
    expect(lastState(room.second).nextAnalysisOverride).toBe("shock");
    await room.first.request("device:action", {
      type: "analysisDecided",
      decision: "shock",
      at: 5000,
    });
    await room.second.roundTrip();
    await room.instructor.roundTrip();
    expect(lastState(room.instructor).nextAnalysisOverride).toBe("auto");
    expect(lastState(room.second).nextAnalysisOverride).toBe("auto");
  });

  it("is broadcast once per change, also when set back to auto by the instructor", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    const before = room.instructor.payloads("session:state").length;
    await command(room.instructor, { type: "setNextAnalysisOverride", decision: "noShock" });
    await command(room.instructor, { type: "setNextAnalysisOverride", decision: "auto" });
    await room.instructor.roundTrip();
    const states = room.instructor
      .payloads("session:state")
      .map((p) => SessionStateSchema.parse(p));
    expect(states.slice(before).map((state) => state.nextAnalysisOverride)).toEqual([
      "noShock",
      "auto",
    ]);
  });

  it("does not broadcast when a decision finds no pending override", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    const before = room.instructor.payloads("session:state").length;
    await room.first.request("device:action", {
      type: "analysisDecided",
      decision: "shock",
      at: 5000,
    });
    await room.instructor.roundTrip();
    expect(room.instructor.payloads("session:state")).toHaveLength(before);
  });

  it("a joining instructor sees the override that is pending", async () => {
    const room = await setupDeviceRoom(OPEN);
    await command(room.instructor, { type: "setNextAnalysisOverride", decision: "noShock" });
    const { client } = await joinRecording(room);
    expect(lastState(client).nextAnalysisOverride).toBe("noShock");
  });
});

describe("active trends for instructors", () => {
  async function trendsRoom(): Promise<DeviceRoom> {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    return room;
  }

  function trendsOf(client: TestClient): readonly object[] {
    return client.payloads("patient:trends").map((payload) => PatientTrendsSchema.parse(payload));
  }

  /** What the instructor of a {@link trendsRoom} received after the replay of its join. */
  function sentSince(client: TestClient): readonly object[] {
    return trendsOf(client).slice(1);
  }

  it("sends an empty list to an instructor that joins while every vital holds", async () => {
    const room = await setupDeviceRoom(OPEN);
    await room.instructor.roundTrip();
    expect(trendsOf(room.instructor)).toEqual([{ trends: [] }]);
  });

  it("sends the trends at the next tick after a transition starts, and once", async () => {
    const room = await trendsRoom();
    room.harness.clock.advanceBy(10_000);
    await command(room.instructor, {
      type: "setVitals",
      vitals: { hr: 0 },
      transitionMs: 42_000,
    });
    expect(sentSince(room.instructor)).toEqual([]);
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    room.harness.clock.advanceBy(5000);
    await room.instructor.roundTrip();
    expect(sentSince(room.instructor)).toEqual([
      { trends: [{ vital: "hr", to: 0, endsAtMs: 52_000 }] },
    ]);
  });

  it("sends again when a target changes and when the last trend ends", async () => {
    const room = await trendsRoom();
    await command(room.instructor, { type: "setVitals", vitals: { hr: 0 }, transitionMs: 20_000 });
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    await command(room.instructor, {
      type: "setVitals",
      vitals: { hr: 90, spo2: 80 },
      transitionMs: 10_000,
    });
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    room.harness.clock.advanceBy(10_000);
    await room.instructor.roundTrip();
    const sent = sentSince(room.instructor);
    expect(sent).toHaveLength(3);
    expect(sent.at(-1)).toEqual({ trends: [] });
  });

  it("sends one event per tick at most, however many commands came", async () => {
    const room = await trendsRoom();
    for (const hr of [10, 20, 30, 40]) {
      await command(room.instructor, { type: "setVitals", vitals: { hr }, transitionMs: 60_000 });
    }
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    await room.instructor.roundTrip();
    expect(sentSince(room.instructor)).toEqual([
      { trends: [{ vital: "hr", to: 40, endsAtMs: 60_000 }] },
    ]);
  });

  it("sends a joining instructor the active trends", async () => {
    const room = await trendsRoom();
    await command(room.instructor, {
      type: "setVitals",
      vitals: { spo2: 70 },
      transitionMs: 30_000,
    });
    const { client } = await joinRecording(room);
    expect(trendsOf(client)).toEqual([{ trends: [{ vital: "spo2", to: 70, endsAtMs: 30_000 }] }]);
  });

  it("never sends trends to a device", async () => {
    const room = await trendsRoom();
    await command(room.instructor, { type: "setVitals", vitals: { hr: 0 }, transitionMs: 30_000 });
    room.harness.clock.advanceBy(TICK_INTERVAL_MS);
    const late = await room.harness.joinDevice(room.session);
    for (const device of [room.first, room.second, late]) {
      await device.roundTrip();
      expect(device.payloads("patient:trends")).toEqual([]);
    }
  });

  it("sends nothing for a session without instructors and keeps ticking", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session);
    harness.clock.advanceBy(10 * TICK_INTERVAL_MS);
    await device.roundTrip();
    expect(device.payloads("patient:trends")).toEqual([]);
  });
});
