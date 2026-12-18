import { afterEach, describe, expect, it, vi } from "vitest";

import { EventLogEntrySchema, PatientSnapshotSchema } from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry } from "@openresus/protocol";

import { TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  ERROR_LEVEL,
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  TEST_DEVICE_ID,
  loggedAt,
  startGatewayServer,
  WARN_LEVEL,
} from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

interface Room {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly device: TestClient;
  readonly otherDevice: TestClient;
  readonly instructor: TestClient;
}

async function setup(): Promise<Room> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  const session = await harness.createSession();
  const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
  const otherDevice = await harness.joinDevice(session, SECOND_CLIENT_ID);
  const instructor = await harness.joinInstructor(session);
  return { harness, session, device, otherDevice, instructor };
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** The session log without its first entry, the `sessionStarted` of the first join. */
function logAfterStart(harness: GatewayHarness, session: CreateSessionResponse): EventLogEntry[] {
  const [started, ...rest] = harness.storage.eventLog.listBySession(session.sessionId);
  expect(started).toMatchObject({ seq: 1, source: "server", type: "sessionStarted" });
  return rest;
}

const POWER_ON = { type: "powerChanged", on: true, at: 1000 };
const SET_VITALS = { type: "setVitals", vitals: { hr: 140 }, transitionMs: 0 };

function instanceOf(session: CreateSessionResponse, clientId: typeof FIRST_CLIENT_ID): string {
  return deriveDeviceInstanceId(session.sessionId, clientId, TEST_DEVICE_ID);
}

describe("device:action", () => {
  it("accepts an action of the device's model and hands it to the runtime", async () => {
    const { device, harness, session } = await setup();
    expect(await device.request("device:action", POWER_ON)).toEqual({ ok: true });
    const [entry] = logAfterStart(harness, session);
    expect(entry).toMatchObject({ source: "device", type: "powerChanged" });
  });

  it("appends the action to the event log with source, session time and device", async () => {
    const { device, harness, session } = await setup();
    harness.clock.advanceBy(4321);
    await device.request("device:action", POWER_ON);
    expect(logAfterStart(harness, session)).toEqual([
      {
        seq: 2,
        sessionTimeMs: 4321,
        source: "device",
        type: "powerChanged",
        deviceInstanceId: instanceOf(session, FIRST_CLIENT_ID),
        payload: { on: true, at: 1000 },
      },
    ]);
  });

  it("tells the instructors, and no device, what was logged", async () => {
    const { device, otherDevice, instructor } = await setup();
    await device.request("device:action", POWER_ON);
    const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
    expect(logged).toMatchObject({ seq: 2, type: "powerChanged", source: "device" });
    await device.roundTrip();
    await otherDevice.roundTrip();
    expect(device.payloads("event:logged")).toEqual([]);
    expect(otherDevice.payloads("event:logged")).toEqual([]);
  });

  it("counts an accepted action as activity", async () => {
    const { device, harness, session } = await setup();
    const before = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;
    harness.clock.advanceBy(120_000);
    await device.request("device:action", POWER_ON);
    expect(harness.storage.sessions.findById(session.sessionId)?.lastActivityAt).not.toBe(before);
  });

  it("refuses an action of an instructor with unauthorized and logs a warning", async () => {
    const { instructor, harness, session } = await setup();
    expect(await instructor.request("device:action", POWER_ON)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(logAfterStart(harness, session)).toEqual([]);
    expect(loggedAt(harness, WARN_LEVEL)).toEqual([
      expect.objectContaining({
        event: "device:action",
        error: "unauthorized",
        role: "instructor",
      }),
    ]);
  });

  it("refuses an action before the socket has joined", async () => {
    const { harness } = await setup();
    const stranger = await harness.connect();
    expect(await stranger.request("device:action", POWER_ON)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(await stranger.request("instructor:command", SET_VITALS)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
  });

  it("refuses an invalid action with invalidPayload and logs the field paths only", async () => {
    const { device, harness, session } = await setup();
    const invalid = {
      type: "defibrillate",
      energyJ: 9876.54321,
      synchronized: false,
      shockNumber: 1,
      at: 1,
    };
    expect(await device.request("device:action", invalid)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    expect(await device.request("device:action", { type: "launch" })).toMatchObject({
      error: "invalidPayload",
    });
    expect(await device.request("device:action", "powerChanged")).toMatchObject({
      error: "invalidPayload",
    });
    expect(logAfterStart(harness, session)).toEqual([]);
    const [first] = loggedAt(harness, WARN_LEVEL);
    expect(first).toMatchObject({ fields: ["energyJ"] });
    expect(JSON.stringify(first)).not.toContain("9876.54321");
    expect(device.socket.connected).toBe(true);
  });

  it("does not need an acknowledgement callback", async () => {
    const { device, instructor } = await setup();
    device.send("device:action", POWER_ON);
    device.send("device:action", { type: "nonsense" });
    expect(EventLogEntrySchema.parse(await instructor.next("event:logged")).type).toBe(
      "powerChanged",
    );
    await device.roundTrip();
    expect(device.socket.connected).toBe(true);
  });

  it("answers internal, logs an error and keeps the socket when handling fails", async () => {
    const { device, harness } = await setup();
    vi.spyOn(harness.storage.eventLog, "append").mockImplementation(() => {
      throw new Error("disk full");
    });
    expect(await device.request("device:action", POWER_ON)).toEqual({
      ok: false,
      error: "internal",
      message: "Internal error",
    });
    expect(loggedAt(harness, ERROR_LEVEL)).toEqual([
      expect.objectContaining({ msg: "handling a message failed", event: "device:action" }),
    ]);
    vi.restoreAllMocks();
    expect(await device.request("device:action", POWER_ON)).toEqual({ ok: true });
  });
});

describe("device:status", () => {
  it("relays the device's own status to the instructors only", async () => {
    const { device, otherDevice, instructor, session } = await setup();
    const envelope = {
      deviceInstanceId: instanceOf(session, FIRST_CLIENT_ID),
      deviceId: TEST_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory" },
    };
    expect(await device.request("device:status", envelope)).toEqual({ ok: true });
    expect(await instructor.next("device:status")).toEqual(envelope);
    await device.roundTrip();
    await otherDevice.roundTrip();
    expect(device.payloads("device:status")).toEqual([]);
    expect(otherDevice.payloads("device:status")).toEqual([]);
  });

  it("refuses the status of another device instance", async () => {
    const { device, instructor, session } = await setup();
    const foreign = {
      deviceInstanceId: instanceOf(session, SECOND_CLIENT_ID),
      deviceId: TEST_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory" },
    };
    expect(await device.request("device:status", foreign)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    await instructor.roundTrip();
    expect(instructor.payloads("device:status")).toEqual([]);
  });

  it("refuses a status from an instructor and an invalid status", async () => {
    const { device, instructor, session } = await setup();
    const status = {
      deviceInstanceId: instanceOf(session, FIRST_CLIENT_ID),
      deviceId: TEST_DEVICE_ID,
      status: { powered: true, setupProfileId: "factory" },
    };
    expect(await instructor.request("device:status", status)).toMatchObject({
      error: "unauthorized",
    });
    expect(
      await device.request("device:status", { ...status, status: { powered: "yes" } }),
    ).toMatchObject({ error: "invalidPayload" });
  });
});

describe("device:event", () => {
  const entry = {
    seq: 0,
    sessionTimeMs: 5,
    source: "device",
    type: "eventMarked",
    payload: { eventKey: "ready", at: 5 },
  };

  it("logs a device's own event with the server's session time and the sender's identity", async () => {
    const { device, harness, session, instructor } = await setup();
    harness.clock.advanceBy(900);
    expect(await device.request("device:event", entry)).toEqual({ ok: true });
    expect(logAfterStart(harness, session)).toEqual([
      expect.objectContaining({
        seq: 2,
        sessionTimeMs: 900,
        source: "device",
        type: "eventMarked",
        deviceInstanceId: instanceOf(session, FIRST_CLIENT_ID),
      }),
    ]);
    expect(EventLogEntrySchema.parse(await instructor.next("event:logged")).seq).toBe(2);
  });

  it("refuses events that claim another source, another device or a server type", async () => {
    const { device, harness, session } = await setup();
    const foreign = { ...entry, deviceInstanceId: instanceOf(session, SECOND_CLIENT_ID) };
    const forged = { ...entry, type: "sessionEnded", payload: {} };
    for (const refused of [{ ...entry, source: "instructor" }, foreign, forged]) {
      expect(await device.request("device:event", refused)).toMatchObject({
        ok: false,
        error: "unauthorized",
      });
    }
    expect(await device.request("device:event", { type: "eventMarked" })).toMatchObject({
      error: "invalidPayload",
    });
    expect(logAfterStart(harness, session)).toEqual([]);
  });

  it("refuses an event from an instructor", async () => {
    const { instructor } = await setup();
    expect(await instructor.request("device:event", entry)).toMatchObject({
      error: "unauthorized",
    });
  });
});

describe("instructor:command", () => {
  it("applies setVitals, setAttachment and setFlags and increments seq by one each", async () => {
    const { instructor, device, harness } = await setup();
    const commands = [
      SET_VITALS,
      { type: "setAttachment", attachment: "pads", value: true },
      { type: "setFlags", flags: { cprInProgress: true } },
    ];
    for (const command of commands) {
      expect(await instructor.request("instructor:command", command)).toEqual({ ok: true });
      // The runtime publishes a change with its next tick.
      harness.clock.advanceBy(TICK_INTERVAL_MS);
    }
    const snapshots = (await device.waitForCount("patient:snapshot", 3)).map((payload) =>
      PatientSnapshotSchema.parse(payload),
    );
    expect(snapshots.map((snapshot) => snapshot.seq)).toEqual([1, 2, 3]);
    expect(snapshots[0]?.vitals.hr).toBe(140);
    expect(snapshots[1]?.attachments.pads).toBe(true);
    expect(snapshots[2]?.flags.cprInProgress).toBe(true);
  });

  it("broadcasts the new snapshot to every socket of the session and no other", async () => {
    const { instructor, device, otherDevice, harness } = await setup();
    const elsewhere = await harness.createSession();
    const outsider = await harness.joinInstructor(elsewhere);
    await instructor.request("instructor:command", SET_VITALS);
    harness.clock.advanceBy(TICK_INTERVAL_MS);
    for (const client of [instructor, device, otherDevice]) {
      const snapshot = PatientSnapshotSchema.parse(await client.next("patient:snapshot"));
      expect(snapshot.seq).toBe(1);
    }
    await outsider.roundTrip();
    expect(outsider.payloads("patient:snapshot")).toEqual([]);
  });

  it("logs a command with source instructor, session time and its fields", async () => {
    const { instructor, harness, session } = await setup();
    harness.clock.advanceBy(2500);
    await instructor.request("instructor:command", SET_VITALS);
    expect(logAfterStart(harness, session)).toEqual([
      {
        seq: 2,
        sessionTimeMs: 2500,
        source: "instructor",
        type: "setVitals",
        payload: { vitals: { hr: 140 }, transitionMs: 0 },
      },
    ]);
  });

  it("numbers the log entries of devices and instructors in one sequence", async () => {
    const { instructor, device, harness, session } = await setup();
    await instructor.request("instructor:command", SET_VITALS);
    await device.request("device:action", POWER_ON);
    await instructor.request("instructor:command", {
      type: "setNextAnalysisOverride",
      decision: "noShock",
    });
    const seqs = logAfterStart(harness, session).map((e) => e.seq);
    expect(seqs).toEqual([2, 3, 4]);
  });

  it("sends event:logged to every instructor", async () => {
    const { instructor, harness, session } = await setup();
    const second = await harness.joinInstructor(session);
    await instructor.request("instructor:command", SET_VITALS);
    expect(EventLogEntrySchema.parse(await second.next("event:logged")).type).toBe("setVitals");
    expect(EventLogEntrySchema.parse(await instructor.next("event:logged")).type).toBe("setVitals");
  });

  it("counts an accepted command as activity", async () => {
    const { instructor, harness, session } = await setup();
    const before = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;
    harness.clock.advanceBy(120_000);
    await instructor.request("instructor:command", SET_VITALS);
    expect(harness.storage.sessions.findById(session.sessionId)?.lastActivityAt).not.toBe(before);
  });

  it("refuses a command from a device and an invalid command", async () => {
    const { instructor, device, harness, session } = await setup();
    expect(await device.request("instructor:command", SET_VITALS)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    const tooHigh = { type: "setVitals", vitals: { hr: 100_000 }, transitionMs: 0 };
    expect(await instructor.request("instructor:command", tooHigh)).toMatchObject({
      error: "invalidPayload",
    });
    expect(await instructor.request("instructor:command", { type: "setVitals" })).toMatchObject({
      error: "invalidPayload",
    });
    expect(logAfterStart(harness, session)).toEqual([]);
    expect(loggedAt(harness, WARN_LEVEL)).toHaveLength(3);
  });

  it("does not count a refused message as activity", async () => {
    const { instructor, harness, session } = await setup();
    const before = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;
    harness.clock.advanceBy(120_000);
    await instructor.request("instructor:command", { type: "nonsense" });
    expect(harness.storage.sessions.findById(session.sessionId)?.lastActivityAt).toBe(before);
  });
});
