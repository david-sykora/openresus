import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";

import { createRecordingLogger } from "./fixtures.test-support.js";
import { MAX_QUEUED_MESSAGES, OutgoingQueue, RATE_LIMIT_RETRY_MS } from "./outgoing-queue.js";

import type { RecordingLogger } from "./fixtures.test-support.js";
import type { OutgoingMessage, TransmitResult } from "./outgoing-queue.js";

interface Transmission {
  readonly message: OutgoingMessage;
  readonly finish: (result: TransmitResult) => void;
}

function message(number: number): OutgoingMessage {
  return { event: "device:action", payload: number };
}

function payloads(transmissions: readonly Transmission[]): readonly unknown[] {
  return transmissions.map((transmission) => transmission.message.payload);
}

interface Rig {
  readonly queue: OutgoingQueue;
  readonly transmissions: Transmission[];
  readonly logger: RecordingLogger;
  readonly clock: FakeClock;
}

function createRig(limit?: number): Rig {
  const transmissions: Transmission[] = [];
  const logger = createRecordingLogger();
  const clock = createFakeClock();
  const queue = new OutgoingQueue({
    transmit: (sent): Promise<TransmitResult> =>
      new Promise<TransmitResult>((resolve) => {
        transmissions.push({ message: sent, finish: resolve });
      }),
    logger,
    clock,
    ...(limit === undefined ? {} : { limit }),
  });
  return { queue, transmissions, logger, clock };
}

async function settle(): Promise<void> {
  for (let round = 0; round < 10; round += 1) {
    await Promise.resolve();
  }
}

describe("outgoing queue", () => {
  it("holds messages while it is not ready and sends the oldest first when it becomes ready", () => {
    const { queue, transmissions } = createRig();
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    expect(transmissions).toHaveLength(0);
    queue.setReady(true);
    expect(payloads(transmissions)).toEqual([1]);
  });

  it("sends one message at a time and in order", async () => {
    const { queue, transmissions } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    queue.enqueue(message(3));
    expect(payloads(transmissions)).toEqual([1]);
    transmissions[0]?.finish("acknowledged");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 2]);
    transmissions[1]?.finish("acknowledged");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 2, 3]);
    transmissions[2]?.finish("acknowledged");
    await settle();
    expect(queue.size).toBe(0);
  });

  it("does not send a refused message again and goes on with the next", async () => {
    const { queue, transmissions } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    transmissions[0]?.finish("refused");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 2]);
    expect(queue.size).toBe(1);
  });

  it("sends a lost message again before any later one", async () => {
    const { queue, transmissions } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    transmissions[0]?.finish("lost");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 1]);
    expect(queue.size).toBe(2);
  });

  it("keeps a throttled message and sends it again only after the retry wait", async () => {
    const { queue, transmissions, clock } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    transmissions[0]?.finish("throttled");
    await settle();
    expect(payloads(transmissions)).toEqual([1]);
    clock.advanceBy(RATE_LIMIT_RETRY_MS - 1);
    await settle();
    expect(payloads(transmissions)).toEqual([1]);
    clock.advanceBy(1);
    await settle();
    expect(payloads(transmissions)).toEqual([1, 1]);
    transmissions[1]?.finish("acknowledged");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 1, 2]);
  });

  it("drops the retry wait of a throttled message when the queue is no longer ready", async () => {
    const { queue, transmissions, clock } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    transmissions[0]?.finish("throttled");
    await settle();
    queue.setReady(false);
    clock.advanceBy(RATE_LIMIT_RETRY_MS);
    await settle();
    expect(payloads(transmissions)).toEqual([1]);
    queue.setReady(true);
    expect(payloads(transmissions)).toEqual([1, 1]);
  });

  it("sends the message in flight again after a re-join and ignores its old answer", async () => {
    const { queue, transmissions } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    queue.setReady(false);
    queue.setReady(true);
    expect(payloads(transmissions)).toEqual([1, 1]);
    transmissions[0]?.finish("acknowledged");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 1]);
    expect(queue.size).toBe(2);
    transmissions[1]?.finish("acknowledged");
    await settle();
    expect(payloads(transmissions)).toEqual([1, 1, 2]);
  });

  it("holds at most 512 messages and drops the oldest with a warning", () => {
    const { queue, logger } = createRig();
    for (let number = 0; number <= MAX_QUEUED_MESSAGES; number += 1) {
      queue.enqueue(message(number));
    }
    expect(MAX_QUEUED_MESSAGES).toBe(512);
    expect(queue.size).toBe(512);
    expect(logger.entries).toEqual([
      { message: "Dropped the oldest queued message", fields: { limit: 512 } },
    ]);
  });

  it("keeps the order of the rest after the oldest was dropped", async () => {
    const { queue, transmissions } = createRig(2);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    queue.enqueue(message(3));
    queue.setReady(true);
    expect(payloads(transmissions)).toEqual([2]);
    transmissions[0]?.finish("acknowledged");
    await settle();
    expect(payloads(transmissions)).toEqual([2, 3]);
  });

  it("does not remove a newer message when the answer for a dropped one arrives", async () => {
    const { queue, transmissions } = createRig(2);
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    queue.enqueue(message(3));
    transmissions[0]?.finish("acknowledged");
    await settle();
    expect(queue.size).toBe(2);
    expect(payloads(transmissions)).toEqual([1, 2]);
  });

  it("drops every message and stops sending when it is cleared", async () => {
    const { queue, transmissions } = createRig();
    queue.setReady(true);
    queue.enqueue(message(1));
    queue.enqueue(message(2));
    queue.clear();
    transmissions[0]?.finish("acknowledged");
    await settle();
    queue.enqueue(message(3));
    expect(queue.size).toBe(1);
    expect(payloads(transmissions)).toEqual([1]);
  });
});
