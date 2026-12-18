import { describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { VITAL_COALESCE_MS } from "./coalesce.js";
import {
  PENDING_CONFIRM_MS,
  createCoalescedVitals,
  displayVital,
  stepBaseVital,
} from "./coalesced-vitals.js";

import type { VitalTargets } from "./coalesced-vitals.js";

describe("coalesced-vitals", () => {
  it("CF-11 two presses 100 ms apart send one command with +2 steps", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    const sent: number[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: (vitals) =>
        new Promise((resolve) => {
          sent.push(vitals.spo2 ?? 0);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    coalescer.push({ spo2: 97 });
    clock.advanceBy(100);
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(sent).toEqual([96]);
    expect(targets).toEqual({ spo2: 96 });
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
  });

  it("MX-43 pushNow shows the target and sends it at once, without the idle time, and cancels a pending press", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    const sent: unknown[] = [];
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: (vitals) => {
        sent.push(vitals);
        return Promise.resolve(true);
      },
      onRefusal: (): void => undefined,
    });
    coalescer.push({ spo2: 97 });
    coalescer.pushNow({ hr: 120 });
    expect(targets).toEqual({ spo2: 97, hr: 120 });
    await Promise.resolve();
    expect(sent).toEqual([{ spo2: 97, hr: 120 }]);
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(sent).toHaveLength(1);
  });

  it("MX-43 a refused pushNow returns the target to the snapshot and reports the refusal", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    const onRefusal = vi.fn();
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: () => Promise.resolve(false),
      onRefusal,
    });
    coalescer.pushNow({ spo2: 80 });
    expect(targets).toEqual({ spo2: 80 });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(targets).toEqual({});
    expect(onRefusal).toHaveBeenCalledTimes(1);
  });

  it("CF-11 queues a press after flush until the acknowledgement returns", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    const sent: number[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 2,
      send: (vitals) =>
        new Promise((resolve) => {
          sent.push(vitals.spo2 ?? 0);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    coalescer.push({ spo2: 95 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(sent).toEqual([95]);
    coalescer.push({ spo2: 94 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(sent).toEqual([95]);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([95, 94]);
  });

  it("CF-11 keeps the held value across an echo snapshot of the first command", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let seq = 3;
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => seq,
      send: () => Promise.resolve(true),
      onRefusal: (): void => undefined,
    });
    coalescer.push({ spo2: 95 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(targets).toEqual({ spo2: 95 });
    coalescer.push({ spo2: 97 });
    seq = 4;
    coalescer.onSnapshotSeq(4);
    expect(targets).toEqual({ spo2: 97 });
  });

  it("CF-11 press after flush before ack keeps the second target across the first echo", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let seq = 3;
    let resolveAck: ((ok: boolean) => void) | undefined;
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => seq,
      send: () =>
        new Promise((resolve) => {
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(targets).toEqual({ spo2: 96 });
    coalescer.push({ spo2: 97 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(targets).toEqual({ spo2: 97 });
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(targets).toEqual({ spo2: 97 });
    seq = 4;
    coalescer.onSnapshotSeq(4);
    expect(targets).toEqual({ spo2: 97 });
  });

  it("CF-11 a refused command reverts the target and announces", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    const refused = vi.fn();
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: () => Promise.resolve(false),
      onRefusal: refused,
    });
    coalescer.push({ spo2: 99 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(targets.spo2).toBeUndefined();
    expect(refused).toHaveBeenCalledOnce();
  });

  it("CF-11 clears a hold 3 s after acknowledgement without a newer snapshot", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: () => Promise.resolve(true),
      onRefusal: (): void => undefined,
    });
    coalescer.push({ hr: 80 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(targets).toEqual({ hr: 80 });
    clock.advanceBy(PENDING_CONFIRM_MS);
    expect(targets.hr).toBeUndefined();
  });

  it("MX-56 hold shows values sent by other means without sending, until a newer snapshot or 3 s", () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let seq = 1;
    const send = vi.fn(() => Promise.resolve(true));
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => seq,
      send,
      onRefusal: (): void => undefined,
    });
    coalescer.hold({ hr: 120, systolic: 110 });
    expect(targets).toEqual({ hr: 120, systolic: 110 });
    clock.advanceBy(VITAL_COALESCE_MS * 2);
    expect(send).not.toHaveBeenCalled();
    // The snapshot of the same seq does not confirm it; a newer one does.
    coalescer.onSnapshotSeq(1);
    expect(targets).toEqual({ hr: 120, systolic: 110 });
    seq = 2;
    coalescer.onSnapshotSeq(2);
    expect(targets).toEqual({});
    coalescer.hold({ rr: 20 });
    expect(targets).toEqual({ rr: 20 });
    clock.advanceBy(PENDING_CONFIRM_MS);
    expect(targets).toEqual({});
  });

  it("CF-11 displayVital prefers held target then snapshot, not the trend", () => {
    expect(displayVital(90, 95)).toBe(95);
    expect(displayVital(90, undefined)).toBe(90);
  });

  it("CF-11 stepBaseVital prefers held, then trend, then snapshot", () => {
    expect(stepBaseVital(90, 95, 92)).toBe(95);
    expect(stepBaseVital(90, undefined, 92)).toBe(92);
    expect(stepBaseVital(90, undefined, undefined)).toBe(90);
  });

  it("CF-11 press after flush then refuse the first drops the later unacked target", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let resolveAck: ((ok: boolean) => void) | undefined;
    const refused = vi.fn();
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: () =>
        new Promise((resolve) => {
          resolveAck = resolve;
        }),
      onRefusal: refused,
    });
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(targets).toEqual({ spo2: 96 });
    coalescer.push({ spo2: 97 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(targets).toEqual({ spo2: 97 });
    resolveAck?.(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(targets.spo2).toBeUndefined();
    expect(refused).toHaveBeenCalledOnce();
  });

  it("CF-11 press 96 then 97 then 96 before ack clears the hold after a newer snapshot", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let seq = 1;
    let resolveAck: ((ok: boolean) => void) | undefined;
    const sent: number[] = [];
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => seq,
      send: (vitals) =>
        new Promise((resolve) => {
          sent.push(vitals.spo2 ?? 0);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(sent).toEqual([96]);
    coalescer.push({ spo2: 97 });
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([96]);
    expect(targets).toEqual({ spo2: 96 });
    seq = 2;
    coalescer.onSnapshotSeq(seq);
    expect(targets.spo2).toBeUndefined();
  });

  it("CF-11 a press still in the coalescer keeps its target when an equal follow-up is dropped", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let seq = 1;
    let resolveAck: ((ok: boolean) => void) | undefined;
    const sent: number[] = [];
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => seq,
      send: (vitals) =>
        new Promise((resolve) => {
          sent.push(vitals.spo2 ?? 0);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    const settle = async (): Promise<void> => {
      await Promise.resolve();
      await Promise.resolve();
    };
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await settle();
    expect(sent).toEqual([96]);
    // 97 then 96 flush into the queue as a waiting follow-up equal to the send in flight.
    coalescer.push({ spo2: 97 });
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await settle();
    // 97 is pressed again and still waits in the coalescer.
    coalescer.push({ spo2: 97 });
    resolveAck?.(true);
    await settle();
    expect(sent).toEqual([96]);
    // The echo snapshot of the 96 command must not release the later 97 hold.
    seq = 2;
    coalescer.onSnapshotSeq(seq);
    expect(targets).toEqual({ spo2: 97 });
    // 97 is sent after the coalescing window and confirmed by its own acknowledgement.
    clock.advanceBy(VITAL_COALESCE_MS);
    await settle();
    expect(sent).toEqual([96, 97]);
    expect(targets).toEqual({ spo2: 97 });
    resolveAck?.(true);
    await settle();
    seq = 3;
    coalescer.onSnapshotSeq(seq);
    expect(targets.spo2).toBeUndefined();
  });

  it("CF-11 refuse within the coalesce window cancels the pending flush", async () => {
    const clock = createFakeClock(0);
    let targets: VitalTargets = {};
    let resolveAck: ((ok: boolean) => void) | undefined;
    const sent: number[] = [];
    const refused = vi.fn();
    const coalescer = createCoalescedVitals({
      clock,
      getTargets: () => targets,
      setTargets: (next) => {
        targets = next;
      },
      snapshotSeq: () => 1,
      send: (vitals) =>
        new Promise((resolve) => {
          sent.push(vitals.spo2 ?? 0);
          resolveAck = resolve;
        }),
      onRefusal: refused,
    });
    coalescer.push({ spo2: 96 });
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    expect(sent).toEqual([96]);
    coalescer.push({ spo2: 97 });
    resolveAck?.(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(refused).toHaveBeenCalledOnce();
    expect(targets.spo2).toBeUndefined();
    clock.advanceBy(VITAL_COALESCE_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([96]);
  });
});
