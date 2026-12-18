import { afterEach, describe, expect, it } from "vitest";

import { EventLogEntrySchema } from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry } from "@openresus/protocol";

import { HEARTBEAT_INTERVAL_MS, TICK_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { TEST_START_ISO } from "../storage/fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  FIRST_CLIENT_ID,
  TEST_DEVICE_ID,
  deviceJoin,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { Storage } from "../storage/index.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const CREATED_AT_MS = Date.parse(TEST_START_ISO);
const OPEN: GatewayHarness[] = [];
const DATABASES: Storage[] = [];

const PACING_ON = {
  type: "pacingChanged",
  on: true,
  rateBpm: 100,
  currentMa: 80,
  mode: "demand",
  paused: false,
  at: 1,
};

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
  for (const storage of DATABASES.splice(0)) {
    storage.close();
  }
});

function captureEntries(harness: GatewayHarness, session: CreateSessionResponse): EventLogEntry[] {
  return harness.storage.eventLog
    .listBySession(session.sessionId)
    .filter((entry) => entry.type === "pacingCaptureChanged");
}

/** Attaches the pads and starts pacing in the same tick, then lets the runtime publish. */
async function startPacing(
  device: TestClient,
  instructor: TestClient,
  harness: GatewayHarness,
): Promise<void> {
  await instructor.request("instructor:command", {
    type: "setAttachment",
    attachment: "pads",
    value: true,
  });
  await device.request("device:action", PACING_ON);
  harness.clock.advanceBy(TICK_INTERVAL_MS);
}

describe("the capture entry in the event log", () => {
  it("appends a server entry for the device at the time of the snapshot and tells the instructors", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    harness.clock.advanceBy(1000);

    await startPacing(device, instructor, harness);

    const [entry, ...others] = captureEntries(harness, session);
    expect(others).toEqual([]);
    expect(entry).toMatchObject({
      source: "server",
      type: "pacingCaptureChanged",
      sessionTimeMs: 1000 + TICK_INTERVAL_MS,
      payload: {
        deviceInstanceId: deriveDeviceInstanceId(
          session.sessionId,
          FIRST_CLIENT_ID,
          TEST_DEVICE_ID,
        ),
        captured: true,
        mechanical: true,
      },
    });
    const logged = (await instructor.waitForCount("event:logged", 3)).map((payload) =>
      EventLogEntrySchema.parse(payload),
    );
    expect(logged.at(-1)).toEqual(entry);
    await device.roundTrip();
    expect(device.payloads("event:logged")).toEqual([]);
  });

  it("writes one entry per change and none while nothing changes", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    harness.clock.advanceBy(3 * HEARTBEAT_INTERVAL_MS);
    expect(captureEntries(harness, session)).toEqual([]);

    await startPacing(device, instructor, harness);
    harness.clock.advanceBy(3 * HEARTBEAT_INTERVAL_MS);
    await device.request("device:action", { ...PACING_ON, on: false, at: 2 });
    harness.clock.advanceBy(TICK_INTERVAL_MS);

    expect(captureEntries(harness, session).map((entry) => entry.payload)).toEqual([
      expect.objectContaining({ captured: true, mechanical: true }),
      expect.objectContaining({ captured: false, mechanical: false }),
    ]);
  });

  it("does not count the server's own entry as activity of the session", async () => {
    const harness = await startGatewayServer();
    OPEN.push(harness);
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    await instructor.request("instructor:command", {
      type: "setAttachment",
      attachment: "pads",
      value: true,
    });
    await device.request("device:action", PACING_ON);
    const before = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;

    harness.clock.advanceBy(120_000);

    expect(captureEntries(harness, session)).toHaveLength(1);
    expect(harness.storage.sessions.findById(session.sessionId)?.lastActivityAt).toBe(before);
  });
});

interface Restarted {
  readonly before: GatewayHarness;
  readonly after: GatewayHarness;
  readonly session: CreateSessionResponse;
}

/** A session with a captured heart; the server stops and a second one starts on the same database. */
async function restartWithCapture(): Promise<Restarted> {
  const before = await startGatewayServer();
  const session = await before.createSession();
  const device = await before.joinDevice(session, FIRST_CLIENT_ID);
  const instructor = await before.joinInstructor(session);
  await startPacing(device, instructor, before);
  expect(captureEntries(before, session)).toHaveLength(1);
  await before.app.close();
  DATABASES.push(before.storage);
  const after = await startGatewayServer({
    storage: before.storage,
    wallClockStartMs: CREATED_AT_MS + 60_000,
  });
  OPEN.push(after);
  return { before, after, session };
}

describe("the capture entry across a restart", () => {
  it("writes one entry for the logged device when the restarted patient is no longer captured, and no more", async () => {
    const { after, session } = await restartWithCapture();
    const device = await after.connect();
    await device.join(deviceJoin(session, FIRST_CLIENT_ID));

    after.clock.advanceBy(5 * HEARTBEAT_INTERVAL_MS);

    const entries = captureEntries(after, session);
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({
      source: "server",
      payload: {
        deviceInstanceId: deriveDeviceInstanceId(
          session.sessionId,
          FIRST_CLIENT_ID,
          TEST_DEVICE_ID,
        ),
        captured: false,
        mechanical: false,
      },
    });
  });

  it("writes no duplicate entry when the restarted patient is captured again before its first snapshot", async () => {
    const { after, session } = await restartWithCapture();
    const device = await after.connect();
    await device.join(deviceJoin(session, FIRST_CLIENT_ID));
    const instructor = await after.joinInstructor(session);

    await startPacing(device, instructor, after);
    after.clock.advanceBy(5 * HEARTBEAT_INTERVAL_MS);

    expect(captureEntries(after, session)).toHaveLength(1);
  });
});
