import { describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import { InstructorTokenSchema, TimeSyncRequestSchema } from "@openresus/protocol";

import { FakeSessionSocket } from "../../session/fake-session-socket.test-support.js";
import {
  TEST_SESSION_ID,
  createRecordingLogger,
  snapshotWire,
  testSessionInfo,
} from "../../session/fixtures.test-support.js";
import { createInstructorSessionClient } from "../client/instructor-session-client.js";
import { sendDefaultProfile } from "./commands.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";

const TOKEN = InstructorTokenSchema.parse("A".repeat(43));

interface Recording {
  readonly client: InstructorSessionClient;
  readonly socket: FakeSessionSocket;
}

async function joinedClient(): Promise<Recording> {
  const socket = new FakeSessionSocket();
  socket.respondTo("session:join", () => ({
    ok: true,
    role: "instructor",
    session: testSessionInfo(),
    sessionTimeMs: 10_000,
    snapshot: snapshotWire(1),
  }));
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    return { ok: true, clientSentAt: request.clientSentAt, sessionTimeMs: 10_000 };
  });
  socket.respondTo("instructor:command", () => ({ ok: true }));
  const client = createInstructorSessionClient({
    socket,
    clock: createFakeClock(1_000),
    logger: createRecordingLogger(),
    httpGet: () => Promise.resolve({ status: 404, json: () => Promise.resolve({}) }),
    sessionId: TEST_SESSION_ID,
    token: TOKEN,
    locale: "en",
  });
  socket.simulateConnect();
  await vi.waitFor(() => {
    expect(client.state()).toBe("joined");
  });
  return { client, socket };
}

describe("preparation commands", () => {
  it("does not send a profile the protocol rejects", async () => {
    const { client, socket } = await joinedClient();
    sendDefaultProfile(client, "NOT-A-DEVICE", "factory");
    sendDefaultProfile(client, "monitor-l15", "NOT-A-PROFILE");
    expect(socket.sentOf("instructor:command")).toEqual([]);
    client.leave();
  });
});
