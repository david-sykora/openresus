import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import {
  PENDING_CONFIRM_MS,
  assignPendingSend,
  clearConfirmedHolds,
  createPendingSendQueue,
  dropPendingKeys,
  markPendingAcknowledged,
  markPendingAcknowledgedForDropped,
  pendingWanted,
  setPendingWanted,
} from "./pending-value.js";

describe("pending-value", () => {
  it("CF-11 holds a target until a newer snapshot after acknowledgement", () => {
    let map = setPendingWanted(new Map(), "spo2", 98);
    expect(pendingWanted(map, "spo2")).toBe(98);
    map = assignPendingSend(map, ["spo2"], 1);
    map = markPendingAcknowledged(map, 1, 4, 1_000);
    expect(pendingWanted(map, "spo2")).toBe(98);
    map = clearConfirmedHolds(map, 4, 1_000);
    expect(pendingWanted(map, "spo2")).toBe(98);
    map = clearConfirmedHolds(map, 5, 1_000);
    expect(pendingWanted(map, "spo2")).toBeUndefined();
  });

  it("CF-11 clears a hold 3 s after acknowledgement without a newer snapshot", () => {
    const clock = createFakeClock(0);
    let map = setPendingWanted(new Map(), "hr", 80);
    map = assignPendingSend(map, ["hr"], 1);
    map = markPendingAcknowledged(map, 1, 2, clock.now());
    clock.advanceBy(PENDING_CONFIRM_MS - 1);
    map = clearConfirmedHolds(map, 2, clock.now());
    expect(pendingWanted(map, "hr")).toBe(80);
    clock.advanceBy(1);
    map = clearConfirmedHolds(map, 2, clock.now());
    expect(pendingWanted(map, "hr")).toBeUndefined();
  });

  it("CF-11 drops a refused key and leaves others", () => {
    let map = setPendingWanted(new Map(), "spo2", 99);
    map = setPendingWanted(map, "hr", 70);
    const result = dropPendingKeys(map, ["spo2"]);
    expect(result.refused).toEqual(["spo2"]);
    expect(pendingWanted(result.next, "spo2")).toBeUndefined();
    expect(pendingWanted(result.next, "hr")).toBe(70);
  });

  it("CF-11 two presses 100 ms apart send one command with the last target", async () => {
    const sent: number[] = [];
    const queue = createPendingSendQueue<number>((value) => {
      sent.push(value);
      return Promise.resolve(true);
    });
    let map = setPendingWanted(new Map(), "spo2", 96);
    map = setPendingWanted(map, "spo2", 97);
    queue.enqueue(pendingWanted(map, "spo2") ?? 0);
    await Promise.resolve();
    expect(sent).toEqual([97]);
  });

  it("CF-11 queues a press after flush until the acknowledgement returns", async () => {
    let resolveAck: ((ok: boolean) => void) | undefined;
    const sent: number[] = [];
    const queue = createPendingSendQueue<number>(
      (value) =>
        new Promise((resolve) => {
          sent.push(value);
          resolveAck = resolve;
        }),
    );
    queue.enqueue(90);
    queue.enqueue(92);
    expect(sent).toEqual([90]);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([90, 92]);
  });

  it("CF-11 an echo snapshot of the first command does not clear a later target", () => {
    let map = setPendingWanted(new Map(), "spo2", 95);
    map = assignPendingSend(map, ["spo2"], 1);
    map = markPendingAcknowledged(map, 1, 3, 500);
    map = setPendingWanted(map, "spo2", 97);
    map = clearConfirmedHolds(map, 4, 500);
    expect(pendingWanted(map, "spo2")).toBe(97);
  });

  it("CF-11 ack of an older send does not confirm a newer unsent hold", () => {
    let map = setPendingWanted(new Map(), "spo2", 96);
    map = assignPendingSend(map, ["spo2"], 1);
    map = setPendingWanted(map, "spo2", 97);
    map = markPendingAcknowledged(map, 1, 3, 500);
    expect(pendingWanted(map, "spo2")).toBe(97);
    expect(map.get("spo2")?.confirmedAtSeq).toBeUndefined();
    map = clearConfirmedHolds(map, 4, 500);
    expect(pendingWanted(map, "spo2")).toBe(97);
  });

  it("double toggle queues a restoring second command after the ack", async () => {
    const sent: boolean[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    const queue = createPendingSendQueue<boolean>(
      (value) =>
        new Promise((resolve) => {
          sent.push(value);
          resolveAck = resolve;
        }),
    );
    queue.enqueue(true);
    queue.enqueue(false);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true, false]);
  });

  it("triple toggle drops a redundant follow-up equal to the confirmed send", async () => {
    const sent: boolean[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    const dropped: boolean[] = [];
    const queue = createPendingSendQueue<boolean>(
      (value) =>
        new Promise((resolve) => {
          sent.push(value);
          resolveAck = resolve;
        }),
      {
        onDroppedAsEqual: (payload): void => {
          dropped.push(payload);
        },
      },
    );
    queue.enqueue(true);
    queue.enqueue(false);
    queue.enqueue(true);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true]);
    expect(dropped).toEqual([true]);
  });

  it("CF-11 markPendingAcknowledgedForDropped confirms an unsent hold that wants the dropped value", () => {
    let map = setPendingWanted(new Map(), "spo2", 96);
    map = markPendingAcknowledgedForDropped(map, [{ key: "spo2", value: 96 }], 3, 500);
    expect(map.get("spo2")?.confirmedAtSeq).toBe(3);
    expect(map.get("spo2")?.confirmedAtMs).toBe(500);
    map = clearConfirmedHolds(map, 4, 500);
    expect(pendingWanted(map, "spo2")).toBeUndefined();
  });

  it("CF-11 markPendingAcknowledgedForDropped leaves a hold that wants another value", () => {
    let map = setPendingWanted(new Map(), "spo2", 97);
    map = markPendingAcknowledgedForDropped(map, [{ key: "spo2", value: 96 }], 3, 500);
    expect(map.get("spo2")?.confirmedAtSeq).toBeUndefined();
    map = clearConfirmedHolds(map, 4, 500);
    expect(pendingWanted(map, "spo2")).toBe(97);
  });

  it("CF-11 markPendingAcknowledgedForDropped leaves a hold that already belongs to a send", () => {
    let map = setPendingWanted(new Map(), "spo2", 96);
    map = assignPendingSend(map, ["spo2"], 2);
    map = markPendingAcknowledgedForDropped(map, [{ key: "spo2", value: 96 }], 3, 500);
    expect(map.get("spo2")?.confirmedAtSeq).toBeUndefined();
  });

  it("CF-11 markPendingAcknowledgedForDropped ignores a key that is not held", () => {
    const map = markPendingAcknowledgedForDropped(new Map(), [{ key: "spo2", value: 96 }], 3, 500);
    expect(map.size).toBe(0);
  });

  it("CF-11 markPendingAcknowledged ignores holds of another send", () => {
    let map = setPendingWanted(new Map(), "spo2", 98);
    map = assignPendingSend(map, ["spo2"], 2);
    map = markPendingAcknowledged(map, 1, 1, 100);
    expect(pendingWanted(map, "spo2")).toBe(98);
    expect(map.get("spo2")?.confirmedAtSeq).toBeUndefined();
  });

  it("CF-11 dropPendingKeys ignores keys that are not held", () => {
    const map = setPendingWanted(new Map(), "spo2", 99);
    const result = dropPendingKeys(map, ["hr"]);
    expect(result.refused).toEqual([]);
    expect(pendingWanted(result.next, "spo2")).toBe(99);
  });
});
