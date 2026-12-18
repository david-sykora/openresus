import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { TimeSyncAckSchema } from "@openresus/protocol";

import { requestWithAck } from "./ack-request.js";
import { FakeSessionSocket } from "./fake-session-socket.test-support.js";
import { createRecordingLogger } from "./fixtures.test-support.js";

import type { LocalFailure } from "./ack-request.js";
import type { z } from "zod";

const TIMEOUT_MS = 1000;

interface Rig {
  readonly socket: FakeSessionSocket;
  readonly clock: FakeClock;
  readonly request: () => Promise<z.output<typeof TimeSyncAckSchema> | LocalFailure>;
}

function setup(): Rig {
  const socket = new FakeSessionSocket();
  const clock = createFakeClock(0);
  const logger = createRecordingLogger();
  return {
    socket,
    clock,
    request: () =>
      requestWithAck({
        socket,
        clock,
        logger,
        timeoutMs: TIMEOUT_MS,
        event: "time:sync",
        payload: { clientSentAt: 5 },
        ackSchema: TimeSyncAckSchema,
      }),
  };
}

describe("requestWithAck", () => {
  it("resolves with the validated acknowledgement and cancels the timeout", async () => {
    const { socket, clock, request } = setup();
    const pending = request();
    socket.sent[0]?.acknowledge({ clientSentAt: 5, sessionTimeMs: 100 });
    expect(await pending).toEqual({ clientSentAt: 5, sessionTimeMs: 100 });
    expect(clock.pendingTimerCount()).toBe(0);
  });

  it("resolves with a timeout failure when no acknowledgement arrives", async () => {
    const { clock, request } = setup();
    const pending = request();
    clock.advanceBy(TIMEOUT_MS - 1);
    clock.advanceBy(1);
    expect(await pending).toEqual({ ok: false, error: "timeout" });
  });

  it("ignores an acknowledgement that arrives after the timeout", async () => {
    const { socket, clock, request } = setup();
    const pending = request();
    clock.advanceBy(TIMEOUT_MS);
    socket.sent[0]?.acknowledge({ clientSentAt: 5, sessionTimeMs: 100 });
    expect(await pending).toEqual({ ok: false, error: "timeout" });
  });

  it("ignores a second acknowledgement", async () => {
    const { socket, request } = setup();
    const pending = request();
    socket.sent[0]?.acknowledge({ clientSentAt: 5, sessionTimeMs: 100 });
    socket.sent[0]?.acknowledge({ clientSentAt: 5, sessionTimeMs: 200 });
    expect(await pending).toEqual({ clientSentAt: 5, sessionTimeMs: 100 });
  });

  it("resolves with an invalid acknowledgement failure for an answer that does not match", async () => {
    const { socket, request } = setup();
    const pending = request();
    socket.sent[0]?.acknowledge({ clientSentAt: 5 });
    expect(await pending).toEqual({ ok: false, error: "invalidAck" });
  });
});
