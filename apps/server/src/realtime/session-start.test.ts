import { afterEach, describe, expect, it, vi } from "vitest";

import type { SessionId } from "@openresus/protocol";

import {
  FIRST_CLIENT_ID,
  deviceJoin,
  loggedAt,
  startGatewayServer,
  ERROR_LEVEL,
} from "./fixtures.test-support.js";

import type { GatewayHarness } from "./fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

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

function statusOf(harness: GatewayHarness, sessionId: SessionId): string | undefined {
  return harness.storage.sessions.findById(sessionId)?.status;
}

function startEntries(harness: GatewayHarness, sessionId: SessionId): number {
  return harness.storage.eventLog
    .listBySession(sessionId)
    .filter((entry) => entry.type === "sessionStarted").length;
}

describe("the start of a session at its first join", () => {
  it("stores the running status and the sessionStarted entry together", async () => {
    const harness = await start();
    const session = await harness.createSession();
    expect(statusOf(harness, session.sessionId)).toBe("idle");
    await harness.joinDevice(session, FIRST_CLIENT_ID);
    expect(statusOf(harness, session.sessionId)).toBe("running");
    expect(startEntries(harness, session.sessionId)).toBe(1);
  });

  it("stores neither when the status write fails after the entry was written", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const { sessions } = harness.storage;
    const original = sessions.updateStatus.bind(sessions);
    vi.spyOn(sessions, "updateStatus").mockImplementation((id, status) => {
      original(id, status);
      throw new Error("disk full");
    });
    const client = await harness.connect();
    const result = await client.join(deviceJoin(session, FIRST_CLIENT_ID));
    expect(result).toEqual({ ok: false, error: "internal", message: "Internal error" });
    expect(statusOf(harness, session.sessionId)).toBe("idle");
    expect(startEntries(harness, session.sessionId)).toBe(0);
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toEqual([]);
    expect(harness.storage.sessionDevices.listBySession(session.sessionId)).toEqual([]);
    expect(loggedAt(harness, ERROR_LEVEL)).toHaveLength(1);
  });

  it("stores neither when the entry write fails", async () => {
    const harness = await start();
    const session = await harness.createSession();
    vi.spyOn(harness.storage.eventLog, "append").mockImplementation(() => {
      throw new Error("disk full");
    });
    const client = await harness.connect();
    const result = await client.join(deviceJoin(session, FIRST_CLIENT_ID));
    expect(result).toMatchObject({ ok: false, error: "internal" });
    expect(statusOf(harness, session.sessionId)).toBe("idle");
    expect(harness.storage.eventLog.listBySession(session.sessionId)).toEqual([]);
  });

  it("starts the session at the next join after a failed start, logging one start", async () => {
    const harness = await start();
    const session = await harness.createSession();
    const { sessions } = harness.storage;
    const original = sessions.updateStatus.bind(sessions);
    const failing = vi.spyOn(sessions, "updateStatus").mockImplementation((id, status) => {
      original(id, status);
      throw new Error("disk full");
    });
    const first = await harness.connect();
    expect(await first.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      ok: false,
      error: "internal",
    });
    failing.mockRestore();
    const second = await harness.connect();
    expect(await second.join(deviceJoin(session, FIRST_CLIENT_ID))).toMatchObject({
      ok: true,
      session: { status: "running" },
    });
    expect(statusOf(harness, session.sessionId)).toBe("running");
    expect(startEntries(harness, session.sessionId)).toBe(1);
  });
});
