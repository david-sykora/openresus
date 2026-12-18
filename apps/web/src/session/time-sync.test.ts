import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import { TimeSyncRequestSchema } from "@openresus/protocol";

import { FakeSessionSocket } from "./fake-session-socket.test-support.js";
import { createRecordingLogger } from "./fixtures.test-support.js";
import { SYNC_INTERVAL_MS, SYNC_SAMPLE_COUNT, measureClockOffset } from "./time-sync.js";

const ACK_TIMEOUT_MS = 1000;

interface SyncRig {
  readonly clock: FakeClock;
  readonly socket: FakeSessionSocket;
  readonly run: (shouldContinue?: () => boolean) => Promise<number | undefined>;
}

/** A rig whose server answers sample number `n` (from 0) with the result of `answer`. */
function createRig(
  answer: (index: number, clock: FakeClock, clientSentAt: number) => unknown,
): SyncRig {
  const clock = createFakeClock(0);
  const socket = new FakeSessionSocket();
  let index = 0;
  socket.respondTo("time:sync", (payload) => {
    const request = TimeSyncRequestSchema.parse(payload);
    const response = answer(index, clock, request.clientSentAt);
    index += 1;
    return response;
  });
  const logger = createRecordingLogger();
  return {
    clock,
    socket,
    run: (shouldContinue = (): boolean => true) =>
      measureClockOffset({ socket, clock, logger, ackTimeoutMs: ACK_TIMEOUT_MS, shouldContinue }),
  };
}

/** The answer of a server whose session time is the local time plus `offsetMs`, with a round trip of `roundTripMs`. */
function symmetricAnswer(
  offsetMs: number,
  roundTripMs: number,
): (index: number, clock: FakeClock, clientSentAt: number) => unknown {
  return (_index, clock, clientSentAt) => {
    clock.advanceBy(roundTripMs / 2);
    const sessionTimeMs = clock.now() + offsetMs;
    clock.advanceBy(roundTripMs / 2);
    return { ok: true, clientSentAt, sessionTimeMs };
  };
}

describe("time sync", () => {
  it("takes 5 samples and uses a synchronisation period of 60 s", () => {
    expect(SYNC_SAMPLE_COUNT).toBe(5);
    expect(SYNC_INTERVAL_MS).toBe(60_000);
  });

  it("sends five time:sync requests, one after another, with the local clock reading", async () => {
    const rig = createRig(symmetricAnswer(4000, 20));
    await rig.run();
    expect(rig.socket.sentOf("time:sync").map((message) => message.payload)).toEqual([
      { clientSentAt: 0 },
      { clientSentAt: 20 },
      { clientSentAt: 40 },
      { clientSentAt: 60 },
      { clientSentAt: 80 },
    ]);
  });

  it("estimates the offset corrected for the round trip", async () => {
    const rig = createRig(symmetricAnswer(4000, 40));
    expect(await rig.run()).toBe(4000);
  });

  it("takes the median, so one slow sample does not matter", async () => {
    const rig = createRig((index, clock, clientSentAt) => {
      if (index === 2) {
        // A slow, asymmetric round trip: the server answers right away, the answer is late.
        const sessionTimeMs = clock.now() + 4000;
        clock.advanceBy(900);
        return { ok: true, clientSentAt, sessionTimeMs };
      }
      return symmetricAnswer(4000, 10)(index, clock, clientSentAt);
    });
    expect(await rig.run()).toBe(4000);
  });

  it("leaves out a sample that times out", async () => {
    const rig = createRig((index, clock, clientSentAt) =>
      index === 0 ? undefined : symmetricAnswer(4000, 10)(index, clock, clientSentAt),
    );
    const estimate = rig.run();
    rig.clock.advanceBy(ACK_TIMEOUT_MS);
    expect(await estimate).toBe(4000);
    expect(rig.socket.sentOf("time:sync")).toHaveLength(5);
  });

  it("leaves out a refused sample and a sample that echoes another time", async () => {
    const rig = createRig((index, clock, clientSentAt) => {
      if (index === 0) {
        return { ok: false, error: "internal" };
      }
      if (index === 1) {
        return { ok: true, clientSentAt: clientSentAt + 1, sessionTimeMs: 99_999 };
      }
      return symmetricAnswer(4000, 10)(index, clock, clientSentAt);
    });
    expect(await rig.run()).toBe(4000);
  });

  it("leaves out a sample whose answer does not match the schema", async () => {
    const rig = createRig((index, clock, clientSentAt) =>
      index === 0
        ? { ok: true, clientSentAt, sessionTimeMs: -5 }
        : symmetricAnswer(4000, 10)(index, clock, clientSentAt),
    );
    expect(await rig.run()).toBe(4000);
  });

  it("gives no estimate when every sample fails", async () => {
    const rig = createRig(() => ({ ok: false, error: "internal" }));
    expect(await rig.run()).toBeUndefined();
  });

  it("stops taking samples when told to stop", async () => {
    const rig = createRig(symmetricAnswer(4000, 10));
    let remaining = 2;
    const estimate = await rig.run(() => {
      remaining -= 1;
      return remaining >= 0;
    });
    expect(rig.socket.sentOf("time:sync")).toHaveLength(2);
    expect(estimate).toBe(4000);
  });
});
