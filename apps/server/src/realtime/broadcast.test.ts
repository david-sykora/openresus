import { afterEach, describe, expect, it } from "vitest";

import {
  EventLogEntrySchema,
  PROTOCOL_VERSION,
  PatientSnapshotSchema,
  SessionStateSchema,
} from "@openresus/protocol";
import type { CreateSessionResponse } from "@openresus/protocol";

import { IDLE_TIMEOUT_MS, expireSessions } from "../domain/sessions/session-expiry.js";
import { HEARTBEAT_INTERVAL_MS } from "../runtime/patient-session-runtime.js";
import { TEST_START_ISO } from "../storage/fixtures.test-support.js";
import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  TEST_DEVICE_ID,
  deviceJoin,
  startGatewayServer,
} from "./fixtures.test-support.js";
import { PREPARATION_RUN } from "./session-run.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];
const RETENTION_DAYS = 30;

async function start(): Promise<GatewayHarness> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  return harness;
}

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

function instanceOf(session: CreateSessionResponse, clientId: typeof FIRST_CLIENT_ID): string {
  return deriveDeviceInstanceId(session.sessionId, clientId, TEST_DEVICE_ID);
}

describe("periodic snapshot", () => {
  it("sends the snapshot to the whole session every 2 seconds of the clock", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session);
    const instructor = await harness.joinInstructor(session);
    expect(HEARTBEAT_INTERVAL_MS).toBe(2000);
    harness.clock.advanceBy(1999);
    await instructor.roundTrip();
    expect(instructor.payloads("patient:snapshot")).toEqual([]);
    harness.clock.advanceBy(1);
    harness.clock.advanceBy(2000);
    for (const client of [device, instructor]) {
      const snapshots = (await client.waitForCount("patient:snapshot", 2)).map((payload) =>
        PatientSnapshotSchema.parse(payload),
      );
      expect(snapshots.map((snapshot) => snapshot.sessionTimeMs)).toEqual([2000, 4000]);
      expect(snapshots.map((snapshot) => snapshot.seq)).toEqual([1, 2]);
    }
  });

  it("sends each session its own snapshots and none to a session without sockets", async () => {
    const harness = await start();
    const first = await harness.createSession();
    harness.clock.advanceBy(1000);
    const second = await harness.createSession();
    const inFirst = await harness.joinInstructor(first);
    const inSecond = await harness.joinInstructor(second);
    harness.clock.advanceBy(HEARTBEAT_INTERVAL_MS);
    const [firstSnapshot] = await inFirst.waitForCount("patient:snapshot", 1);
    const [secondSnapshot] = await inSecond.waitForCount("patient:snapshot", 1);
    expect(PatientSnapshotSchema.parse(firstSnapshot).sessionTimeMs).toBe(3000);
    expect(PatientSnapshotSchema.parse(secondSnapshot).sessionTimeMs).toBe(2000);
  });

  it("sends nothing when no session is active", async () => {
    const harness = await start();
    const client = await harness.connect();
    harness.clock.advanceBy(10 * HEARTBEAT_INTERVAL_MS);
    expect(await client.request("session:join", {})).toMatchObject({ ok: false });
    expect(client.payloads("patient:snapshot")).toEqual([]);
  });
});

describe("session:state", () => {
  it("tells every socket of the session about a device that joins", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const instructor = await harness.joinInstructor(session);
    await harness.joinDevice(session, FIRST_CLIENT_ID);
    const states = (await instructor.waitForCount("session:state", 2)).map((payload) =>
      SessionStateSchema.parse(payload),
    );
    expect(states[0]).toEqual({
      status: "running",
      run: PREPARATION_RUN,
      devices: [],
      nextAnalysisOverride: "auto",
      checklistId: null,
      defaultSetupProfiles: {},
      scenario: null,
    });
    expect(states[1]).toEqual({
      status: "running",
      run: PREPARATION_RUN,
      devices: [
        {
          deviceInstanceId: instanceOf(session, FIRST_CLIENT_ID),
          deviceId: TEST_DEVICE_ID,
          connected: true,
          label: null,
          setupProfileId: null,
        },
      ],
      nextAnalysisOverride: "auto",
      checklistId: null,
      defaultSetupProfiles: {},
      scenario: null,
    });
  });

  it("tells the session when a device disconnects, and stores it as not connected", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const instructor = await harness.joinInstructor(session);
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await instructor.waitForCount("session:state", 2);
    device.close();
    const states = await instructor.waitForCount("session:state", 3);
    expect(SessionStateSchema.parse(states[2]).devices).toEqual([
      expect.objectContaining({ connected: false }),
    ]);
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({ connected: false }),
    ]);
  });

  it("keeps a device connected while another socket of the same device instance is open", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const instructor = await harness.joinInstructor(session);
    const first = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const second = await harness.connect();
    await second.join(deviceJoin(session, FIRST_CLIENT_ID));
    await instructor.waitForCount("session:state", 3);
    first.close();
    const afterFirst = await instructor.waitForCount("session:state", 4);
    expect(SessionStateSchema.parse(afterFirst[3]).devices).toEqual([
      expect.objectContaining({ connected: true }),
    ]);
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({ connected: true }),
    ]);
    second.close();
    const afterSecond = await instructor.waitForCount("session:state", 5);
    expect(SessionStateSchema.parse(afterSecond[4]).devices).toEqual([
      expect.objectContaining({ connected: false }),
    ]);
  });

  it("tells the session when an instructor leaves and lists every known device", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const other = await harness.joinDevice(session, SECOND_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    other.close();
    await device.waitForCount("session:state", 4);
    instructor.close();
    const states = await device.waitForCount("session:state", 5);
    const last = SessionStateSchema.parse(states[4]);
    expect(last.devices.map((entry) => entry.connected).sort()).toEqual([false, true]);
  });

  it("acknowledges the join before it announces the new state", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const result = await client.join(deviceJoin(session, FIRST_CLIENT_ID));
    expect(result.ok).toBe(true);
    expect(SessionStateSchema.parse(await client.next("session:state")).status).toBe("running");
  });
});

describe("a session that the expiry job ends", () => {
  function endIdleSession(harness: GatewayHarness): void {
    const later = Date.parse(TEST_START_ISO) + IDLE_TIMEOUT_MS + 60_000;
    const result = expireSessions(harness.storage.sessions, later, RETENTION_DAYS, (id) => {
      harness.sessionEnds.publish(id);
    });
    expect(result.ended).toBe(1);
  }

  it("logs sessionEnded, announces the ended state and disconnects the sockets", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    harness.clock.advanceBy(3000);
    endIdleSession(harness);
    const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
    expect(logged).toMatchObject({ source: "server", type: "sessionEnded", sessionTimeMs: 3000 });
    for (const client of [device, instructor]) {
      expect(await client.closed()).toBe("io server disconnect");
      const last = client.payloads("session:state").at(-1);
      expect(SessionStateSchema.parse(last).status).toBe("ended");
    }
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({ seq: 1, source: "server", type: "sessionStarted" }),
      expect.objectContaining({ seq: 2, source: "server", type: "sessionEnded" }),
    ]);
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({ connected: false }),
    ]);
  });

  it("refuses a later join to the ended session", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    endIdleSession(harness);
    await device.closed();
    const again = await harness.connect();
    expect(await again.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "notFound",
    });
    const instructor = await harness.connect();
    const result = await instructor.join({
      protocolVersion: PROTOCOL_VERSION,
      role: "instructor",
      sessionId: session.sessionId,
      instructorToken: session.instructorToken,
    });
    expect(result).toMatchObject({ ok: false, error: "sessionEnded" });
  });

  it("leaves the other sessions alone", async () => {
    const harness = await start();
    const ended = await harness.createSession();
    const other = await harness.createSession();
    await harness.joinDevice(ended, FIRST_CLIENT_ID);
    const bystander = await harness.joinDevice(other, FIRST_CLIENT_ID);
    harness.storage.sessions.updateStatus(ended.sessionId, "ended");
    harness.sessionEnds.publish(ended.sessionId);
    await bystander.roundTrip();
    expect(bystander.socket.connected).toBe(true);
    expect(bystander.payloads("session:state")).toHaveLength(1);
  });

  it("ends a session that has no connected socket and no runtime", async () => {
    const harness = await start();
    const session = await harness.createSession();
    harness.storage.sessions.updateStatus(session.sessionId, "ended");
    harness.sessionEnds.publish(session.sessionId);
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({ source: "server", type: "sessionEnded", sessionTimeMs: 0 }),
    ]);
  });
});
