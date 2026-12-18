import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ClientIdSchema,
  FACTORY_SETUP_PROFILE_ID,
  PROTOCOL_VERSION,
  SessionStateSchema,
  monitorL15FactoryProfile,
} from "@openresus/protocol";
import type { CreateSessionResponse, SessionJoinAckResult } from "@openresus/protocol";

import { deriveDeviceInstanceId } from "./device-instance-id.js";
import {
  ERROR_LEVEL,
  FIRST_CLIENT_ID,
  SECOND_CLIENT_ID,
  TEST_DEVICE_ID,
  deviceJoin,
  instructorJoin,
  loggedAt,
  startGatewayServer,
  WARN_LEVEL,
} from "./fixtures.test-support.js";
import { JOIN_ATTEMPT_LIMIT } from "./join-rate-limiter.js";
import { REFUSAL_LOG_LINES } from "./socket-guard.js";

import type { TestServerOptions } from "../http/fixtures.test-support.js";
import type { GatewayHarness, TestClient } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

async function start(options: TestServerOptions = {}): Promise<GatewayHarness> {
  const harness = await startGatewayServer(options);
  OPEN.push(harness);
  return harness;
}

afterEach(async () => {
  vi.restoreAllMocks();
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

function clientId(index: number): ReturnType<typeof ClientIdSchema.parse> {
  return ClientIdSchema.parse(`00000003-0000-4000-8000-${String(index).padStart(12, "0")}`);
}

interface JoinOutcome {
  readonly client: TestClient;
  readonly result: SessionJoinAckResult;
}

async function joined(
  harness: GatewayHarness,
  session: CreateSessionResponse,
): Promise<JoinOutcome> {
  const client = await harness.connect();
  return { client, result: await client.join(deviceJoin(session, FIRST_CLIENT_ID)) };
}

describe("session:join as a device", () => {
  it("acknowledges with the session, the snapshot, the session time and the instance id", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const { result } = await joined(harness, session);
    expect(result).toMatchObject({
      ok: true,
      role: "device",
      sessionTimeMs: 0,
      session: {
        sessionId: session.sessionId,
        sessionCode: session.sessionCode,
        status: "running",
        allowedDevices: [TEST_DEVICE_ID],
      },
      snapshot: { seq: 0 },
      deviceInstanceId: deriveDeviceInstanceId(session.sessionId, FIRST_CLIENT_ID, TEST_DEVICE_ID),
    });
  });

  it("accepts the session code in lower case", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const payload = {
      ...deviceJoin(session, FIRST_CLIENT_ID),
      sessionCode: session.sessionCode.toLowerCase(),
    };
    expect(await client.join(payload)).toMatchObject({ ok: true, role: "device" });
  });

  it("gives a reconnecting device the same instance id and another tab a new one", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const first = (await joined(harness, session)).result;
    const again = (await joined(harness, session)).result;
    const other = await (await harness.connect()).join(deviceJoin(session, SECOND_CLIENT_ID));
    if (!first.ok || first.role !== "device" || !again.ok || again.role !== "device") {
      throw new Error("expected two device joins");
    }
    if (!other.ok || other.role !== "device") {
      throw new Error("expected a device join");
    }
    expect(again.deviceInstanceId).toBe(first.deviceInstanceId);
    expect(other.deviceInstanceId).not.toBe(first.deviceInstanceId);
  });

  it("stores the device as connected", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const { result } = await joined(harness, session);
    if (!result.ok || result.role !== "device") {
      throw new Error("expected a device join");
    }
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toEqual([
      expect.objectContaining({
        deviceInstanceId: result.deviceInstanceId,
        deviceId: TEST_DEVICE_ID,
        connected: true,
        setupProfile: null,
      }),
    ]);
  });

  it("keeps the setup profile of a device that joins again", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const first = (await joined(harness, session)).result;
    if (!first.ok || first.role !== "device") {
      throw new Error("expected a device join");
    }
    const snapshot = {
      profileId: FACTORY_SETUP_PROFILE_ID,
      profile: monitorL15FactoryProfile,
    };
    harness.storage.sessionDevices.upsert({
      sessionId: session.sessionId,
      deviceInstanceId: first.deviceInstanceId,
      deviceId: TEST_DEVICE_ID,
      setupProfile: snapshot,
      connected: true,
    });
    await joined(harness, session);
    const [stored] = harness.storage.sessionDevices.listBySession(session.sessionId);
    expect(stored?.setupProfile).toEqual(snapshot);
  });

  it("counts an accepted join as activity", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const before = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;
    harness.clock.advanceBy(60_000);
    await joined(harness, session);
    const after = harness.storage.sessions.findById(session.sessionId)?.lastActivityAt;
    expect(after).not.toBe(before);
  });

  it("answers notFound for a code no active session has", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const unknown = session.sessionCode === "AAAAAA" ? "BBBBBB" : "AAAAAA";
    const result = await client.join({
      ...deviceJoin(session, FIRST_CLIENT_ID),
      sessionCode: unknown,
    });
    expect(result).toMatchObject({ ok: false, error: "notFound" });
  });

  it("answers notFound for the code of a session that has ended", async () => {
    const harness = await start();
    const session = await harness.createSession();
    harness.storage.sessions.updateStatus(session.sessionId, "ended");
    const { result } = await joined(harness, session);
    expect(result).toMatchObject({ ok: false, error: "notFound" });
  });

  it("answers unauthorized for a device model the session does not allow", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const record = harness.storage.sessions.findById(session.sessionId);
    if (record === undefined) {
      throw new Error("the session is missing");
    }
    vi.spyOn(harness.storage.sessions, "findActiveByCode").mockReturnValue({
      ...record,
      allowedDevices: [],
    });
    const { result } = await joined(harness, session);
    expect(result).toMatchObject({ ok: false, error: "unauthorized" });
  });
});

describe("session:join as an instructor", () => {
  it("acknowledges with the session, the snapshot and the session time", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const result = await client.join(instructorJoin(session));
    expect(result).toMatchObject({
      ok: true,
      role: "instructor",
      sessionTimeMs: 0,
      session: { sessionId: session.sessionId, status: "running" },
      snapshot: { seq: 0 },
    });
    expect(result).not.toHaveProperty("deviceInstanceId");
  });

  it("answers unauthorized for a wrong token", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const wrong = "A".repeat(43);
    const result = await client.join({ ...instructorJoin(session), instructorToken: wrong });
    expect(result).toMatchObject({ ok: false, error: "unauthorized" });
  });

  it("answers an unknown session like a wrong token", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const unknown = "00000000-0000-4000-8000-000000000999";
    const wrongToken = await client.join({
      ...instructorJoin(session),
      instructorToken: "B".repeat(43),
    });
    const unknownSession = await client.join({ ...instructorJoin(session), sessionId: unknown });
    expect(unknownSession).toEqual(wrongToken);
  });

  it("answers sessionEnded for a session that has ended", async () => {
    const harness = await start();
    const session = await harness.createSession();
    harness.storage.sessions.updateStatus(session.sessionId, "ended");
    const client = await harness.connect();
    expect(await client.join(instructorJoin(session))).toMatchObject({
      ok: false,
      error: "sessionEnded",
    });
  });
});

describe("session:join refusals", () => {
  it("answers invalidPayload for a payload that is not a join request", async () => {
    const harness = await start();
    const client = await harness.connect();
    for (const payload of [undefined, null, "join", 42, {}, { role: "admin" }]) {
      expect(await client.request("session:join", payload)).toMatchObject({
        ok: false,
        error: "invalidPayload",
      });
    }
    // Six refusals, but one socket writes at most five lines in ten seconds.
    expect(loggedAt(harness, WARN_LEVEL)).toHaveLength(REFUSAL_LOG_LINES);
    expect(client.socket.connected).toBe(true);
  });

  it("answers invalidPayload for a malformed or extra field and logs only the field paths", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const payload = { ...deviceJoin(session, FIRST_CLIENT_ID), clientId: "tab-secret", extra: 1 };
    expect(await client.request("session:join", payload)).toMatchObject({
      ok: false,
      error: "invalidPayload",
    });
    const [warning] = loggedAt(harness, WARN_LEVEL);
    expect(warning).toMatchObject({ msg: "socket join refused", event: "session:join" });
    expect(JSON.stringify(warning)).not.toContain("tab-secret");
  });

  it("answers protocolMismatch for another protocol version", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const payload = {
      ...deviceJoin(session, FIRST_CLIENT_ID),
      protocolVersion: PROTOCOL_VERSION + 1,
    };
    expect(await client.join(payload)).toMatchObject({ ok: false, error: "protocolMismatch" });
  });

  it("SI-12 answers protocolMismatch to a client of the version before", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const payload = {
      ...deviceJoin(session, FIRST_CLIENT_ID),
      protocolVersion: PROTOCOL_VERSION - 1,
    };
    expect(await client.join(payload)).toMatchObject({ ok: false, error: "protocolMismatch" });
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toHaveLength(0);
  });

  it("answers conflict to a second join on the same socket, and stays in the first session", async () => {
    const harness = await start();
    const first = await harness.createSession();
    const second = await harness.createSession();
    const { client } = await joined(harness, first);
    expect(await client.join(instructorJoin(second))).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(await client.join(deviceJoin(first, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(harness.storage.sessionDevices.listBySession(second.sessionId)).toHaveLength(0);
  });

  it("does not need an acknowledgement callback", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    client.send("session:join", deviceJoin(session, FIRST_CLIENT_ID));
    expect(await client.next("session:state")).toMatchObject({ status: "running" });
    client.send("session:join", "nonsense");
    await client.roundTrip();
    expect(client.socket.connected).toBe(true);
  });

  it("answers internal and logs an error when handling the join fails", async () => {
    const harness = await start();
    const session = await harness.createSession();
    vi.spyOn(harness.storage.sessions, "findActiveByCode").mockImplementation(() => {
      throw new Error("database is gone");
    });
    const { client, result } = await joined(harness, session);
    expect(result).toMatchObject({ ok: false, error: "internal" });
    expect(JSON.stringify(result)).not.toContain("database");
    expect(loggedAt(harness, ERROR_LEVEL)).toHaveLength(1);
    expect(client.socket.connected).toBe(true);
  });
});

describe("join rate limit", () => {
  async function attempts(client: TestClient, count: number): Promise<unknown[]> {
    const results: unknown[] = [];
    for (let attempt = 0; attempt < count; attempt += 1) {
      results.push(await client.request("session:join", {}));
    }
    return results;
  }

  it("answers rateLimited after 10 refused join attempts of a minute", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    const refused = await attempts(client, JOIN_ATTEMPT_LIMIT);
    expect(refused).toSatisfy((results: unknown[]) =>
      results.every((result) => JSON.stringify(result).includes("invalidPayload")),
    );
    expect(await client.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "rateLimited",
    });
    expect(JOIN_ATTEMPT_LIMIT).toBe(10);
  });

  it("counts only refused joins, so a whole room can join again from one address", async () => {
    const harness = await start();
    const session = await harness.createSession();
    for (let tab = 0; tab <= JOIN_ATTEMPT_LIMIT + 1; tab += 1) {
      const client = await harness.connect();
      expect(await client.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({ ok: true });
    }
  });

  it("counts the attempts of all sockets of one address together", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const guesser = await harness.connect();
    await attempts(guesser, JOIN_ATTEMPT_LIMIT);
    const other = await harness.connect();
    expect(await other.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "rateLimited",
    });
  });

  it("allows joins again when the minute is over", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const client = await harness.connect();
    await attempts(client, JOIN_ATTEMPT_LIMIT + 1);
    harness.clock.advanceBy(60_000);
    expect(await client.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({ ok: true });
  });

  it("ignores a forwarded address when no proxy is trusted", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const headers = { "X-Forwarded-For": "203.0.113.7" };
    const guesser = await harness.connect({ headers });
    await attempts(guesser, JOIN_ATTEMPT_LIMIT);
    const other = await harness.connect({ headers: { "X-Forwarded-For": "203.0.113.8" } });
    expect(await other.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      error: "rateLimited",
    });
  });

  it("counts per forwarded address behind a trusted proxy", async () => {
    const harness = await start({ config: { trustProxy: 1 } });
    const session = await harness.createSession();
    const guesser = await harness.connect({ headers: { "X-Forwarded-For": "203.0.113.7" } });
    await attempts(guesser, JOIN_ATTEMPT_LIMIT + 1);
    const guessed = await guesser.join(deviceJoin(session, FIRST_CLIENT_ID));
    const other = await harness.connect({ headers: { "X-Forwarded-For": "203.0.113.8" } });
    expect(guessed).toMatchObject({ ok: false, error: "rateLimited" });
    expect(await other.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({ ok: true });
  });

  it("uses the address the trusted proxy appended, not the ones the client sent", async () => {
    const harness = await start({ config: { trustProxy: 1 } });
    const session = await harness.createSession();
    const first = await harness.connect({
      headers: { "X-Forwarded-For": "198.51.100.1, 203.0.113.7" },
    });
    await attempts(first, JOIN_ATTEMPT_LIMIT);
    const second = await harness.connect({
      headers: { "X-Forwarded-For": "192.0.2.9, 203.0.113.7" },
    });
    expect(await second.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      error: "rateLimited",
    });
  });
});

describe("socket limits", () => {
  it("refuses a device over MAX_DEVICES_PER_SESSION with conflict", async () => {
    const harness = await start({ config: { maxDevicesPerSession: 2 } });
    const session = await harness.createSession();
    await harness.joinDevice(session, clientId(1));
    await harness.joinDevice(session, clientId(2));
    const third = await harness.connect();
    expect(await third.join(deviceJoin(session, clientId(3)))).toMatchObject({
      ok: false,
      error: "conflict",
    });
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toHaveLength(2);
  });

  it("does not count a reconnect of a known (clientId, deviceId) twice", async () => {
    const harness = await start({ config: { maxDevicesPerSession: 2 } });
    const session = await harness.createSession();
    await harness.joinDevice(session, clientId(1));
    await harness.joinDevice(session, clientId(2));
    const again = await harness.connect();
    expect(await again.join(deviceJoin(session, clientId(1)))).toMatchObject({
      ok: true,
      role: "device",
    });
  });

  it("makes room again when a device has gone", async () => {
    const harness = await start({ config: { maxDevicesPerSession: 1 } });
    const session = await harness.createSession();
    const observer = await harness.joinInstructor(session);
    const first = await harness.joinDevice(session, clientId(1));
    await observer.waitForCount("session:state", 2);
    first.close();
    const states = await observer.waitForCount("session:state", 3);
    expect(SessionStateSchema.parse(states[2]).devices[0]?.connected).toBe(false);
    const second = await harness.connect();
    expect(await second.join(deviceJoin(session, clientId(2)))).toMatchObject({ ok: true });
  });

  it("refuses an instructor over MAX_INSTRUCTORS_PER_SESSION with conflict", async () => {
    const harness = await start({ config: { maxInstructorsPerSession: 1 } });
    const session = await harness.createSession();
    await harness.joinInstructor(session);
    const second = await harness.connect();
    expect(await second.join(instructorJoin(session))).toMatchObject({
      ok: false,
      error: "conflict",
    });
  });

  it("counts the limits per session", async () => {
    const harness = await start({
      config: { maxInstructorsPerSession: 1, maxDevicesPerSession: 1 },
    });
    const first = await harness.createSession();
    const second = await harness.createSession();
    await harness.joinInstructor(first);
    await harness.joinDevice(first, clientId(1));
    await harness.joinInstructor(second);
    await harness.joinDevice(second, clientId(1));
    expect(harness.storage.sessionDevices.listBySession(first.sessionId)).toHaveLength(1);
    expect(harness.storage.sessionDevices.listBySession(second.sessionId)).toHaveLength(1);
  });
});
