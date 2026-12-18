import { afterEach, describe, expect, it, vi } from "vitest";

import { EventLogEntrySchema, SessionStateSchema } from "@openresus/protocol";
import type { CreateSessionResponse, EventLogEntry } from "@openresus/protocol";

import {
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  deviceJoin,
  instructorJoin,
  startGatewayServer,
} from "./fixtures.test-support.js";

import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

interface Room {
  readonly harness: GatewayHarness;
  readonly session: CreateSessionResponse;
  readonly device: TestClient;
  readonly instructor: TestClient;
}

const OPEN: GatewayHarness[] = [];
const END_SESSION = { type: "endSession" };
const POWER_ON = { type: "powerChanged", on: true, at: 1 };

async function start(): Promise<GatewayHarness> {
  const harness = await startGatewayServer();
  OPEN.push(harness);
  return harness;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

function failToAppend(harness: GatewayHarness): void {
  vi.spyOn(harness.storage.eventLog, "append").mockImplementation(() => {
    throw new Error("disk full");
  });
}

function logOf(harness: GatewayHarness, session: CreateSessionResponse): readonly EventLogEntry[] {
  return harness.storage.eventLog.listBySession(session.sessionId);
}

function statusOf(harness: GatewayHarness, session: CreateSessionResponse): string | undefined {
  return harness.storage.sessions.findById(session.sessionId)?.status;
}

describe("a session starts at its first accepted join", () => {
  it("is idle until someone joins", async () => {
    const harness = await start();
    const session = await harness.createSession();
    expect(statusOf(harness, session)).toBe("idle");
    expect(logOf(harness, session)).toEqual([]);
  });

  it("becomes running at the first join of a device and logs sessionStarted once", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.connect();
    const result = await device.join(deviceJoin(session, FIRST_CLIENT_ID));
    expect(result).toMatchObject({ ok: true, session: { status: "running" } });
    expect(statusOf(harness, session)).toBe("running");
    expect(logOf(harness, session)).toEqual([
      { seq: 1, sessionTimeMs: 0, source: "server", type: "sessionStarted", payload: {} },
    ]);
  });

  it("starts the session at the first join of an instructor, and tells that instructor", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const instructor = await harness.connect();
    const result = await instructor.join(instructorJoin(session));
    expect(result).toMatchObject({ ok: true, session: { status: "running" } });
    const logged = EventLogEntrySchema.parse(await instructor.next("event:logged"));
    expect(logged).toMatchObject({ seq: 1, source: "server", type: "sessionStarted" });
    expect(SessionStateSchema.parse(await instructor.next("session:state")).status).toBe("running");
  });

  it("sends session:state with status running to the whole session after the first join", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    expect(SessionStateSchema.parse(await device.next("session:state")).status).toBe("running");
  });

  it("does not start the session again for later joins, other roles or a reconnect", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const first = await harness.joinDevice(session, FIRST_CLIENT_ID);
    await harness.joinInstructor(session);
    await harness.joinDevice(session, SECOND_CLIENT_ID);
    first.close();
    await harness.joinDevice(session, FIRST_CLIENT_ID);
    const started = logOf(harness, session).filter((entry) => entry.type === "sessionStarted");
    expect(started).toHaveLength(1);
  });

  it("does not start a session for a refused join", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    await client.join({ ...instructorJoin(session), instructorToken: "A".repeat(43) });
    await client.join({ ...deviceJoin(session, FIRST_CLIENT_ID), protocolVersion: 99 });
    expect(statusOf(harness, session)).toBe("idle");
    expect(logOf(harness, session)).toEqual([]);
  });

  it("leaves a paused session paused and logs no second start", async () => {
    const harness = await start();
    const session = await harness.createSession();
    await harness.joinDevice(session, FIRST_CLIENT_ID);
    harness.storage.sessions.updateStatus(session.sessionId, "paused");
    const instructor = await harness.connect();
    const result = await instructor.join(instructorJoin(session));
    expect(result).toMatchObject({ ok: true, session: { status: "paused" } });
    expect(statusOf(harness, session)).toBe("paused");
    expect(logOf(harness, session)).toHaveLength(1);
  });

  it("answers internal and keeps the session idle when the start cannot be logged", async () => {
    const harness = await start();
    const session = await harness.createSession();
    failToAppend(harness);
    const device = await harness.connect();
    expect(await device.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "internal",
    });
    expect(statusOf(harness, session)).toBe("idle");
  });
});

describe("the endSession command", () => {
  async function room(): Promise<Room> {
    const harness = await start();
    const session = await harness.createSession();
    const device = await harness.joinDevice(session, FIRST_CLIENT_ID);
    const instructor = await harness.joinInstructor(session);
    return { harness, session, device, instructor };
  }

  it("acknowledges the instructor first and then disconnects every socket", async () => {
    const { instructor, device } = await room();
    const received: string[] = [];
    const ending = instructor.request("instructor:command", END_SESSION).then((ack) => {
      received.push("ack");
      return ack;
    });
    const closed = instructor.closed().then(() => received.push("disconnect"));
    expect(await ending).toEqual({ ok: true });
    await closed;
    expect(received).toEqual(["ack", "disconnect"]);
    expect(await device.closed()).toBe("io server disconnect");
    expect(await instructor.closed()).toBe("io server disconnect");
  });

  it("sets the status ended and logs endSession and sessionEnded", async () => {
    const { harness, session, instructor } = await room();
    harness.clock.advanceBy(2000);
    await instructor.request("instructor:command", END_SESSION);
    await instructor.closed();
    expect(statusOf(harness, session)).toBe("ended");
    expect(logOf(harness, session).map((entry) => [entry.seq, entry.source, entry.type])).toEqual([
      [1, "server", "sessionStarted"],
      [2, "instructor", "endSession"],
      [3, "server", "sessionEnded"],
    ]);
    expect(logOf(harness, session).at(-1)?.sessionTimeMs).toBe(2000);
  });

  it("sends session:state ended to every socket and event:logged to the instructors", async () => {
    const { device, instructor } = await room();
    await instructor.request("instructor:command", END_SESSION);
    await device.closed();
    await instructor.closed();
    for (const client of [device, instructor]) {
      const last = SessionStateSchema.parse(client.payloads("session:state").at(-1));
      expect(last.status).toBe("ended");
    }
    const types = instructor
      .payloads("event:logged")
      .map((entry) => EventLogEntrySchema.parse(entry).type);
    expect(types).toEqual(["endSession", "sessionEnded"]);
    expect(device.payloads("event:logged")).toEqual([]);
  });

  it("marks the devices as not connected and refuses later joins", async () => {
    const { harness, session, device, instructor } = await room();
    await instructor.request("instructor:command", END_SESSION);
    await device.closed();
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({ connected: false }),
    ]);
    const late = await harness.connect();
    expect(await late.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      error: "notFound",
    });
    expect(await late.join(instructorJoin(session))).toMatchObject({ error: "sessionEnded" });
  });

  it("leaves other sessions running", async () => {
    const { harness, instructor } = await room();
    const other = await harness.createSession();
    const bystander = await harness.joinDevice(other, FIRST_CLIENT_ID);
    await instructor.request("instructor:command", END_SESSION);
    await instructor.closed();
    await bystander.roundTrip();
    expect(bystander.socket.connected).toBe(true);
    expect(statusOf(harness, other)).toBe("running");
  });

  it("refuses the command from a device and keeps the session running", async () => {
    const { harness, session, device } = await room();
    expect(await device.request("instructor:command", END_SESSION)).toMatchObject({
      ok: false,
      error: "unauthorized",
    });
    expect(await device.request("device:action", POWER_ON)).toEqual({ ok: true });
    expect(statusOf(harness, session)).toBe("running");
  });

  it("does not end the session when the command cannot be logged, and answers internal", async () => {
    const { harness, session, instructor } = await room();
    failToAppend(harness);
    expect(await instructor.request("instructor:command", END_SESSION)).toMatchObject({
      ok: false,
      error: "internal",
    });
    expect(statusOf(harness, session)).toBe("running");
    expect(instructor.socket.connected).toBe(true);
  });
});
