import { describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { createPendingToggle } from "./pending-toggle.js";

describe("pending-toggle", () => {
  it("double press within one round trip ends in the original state with one second command", async () => {
    const clock = createFakeClock(0);
    const sent: boolean[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => 1,
      send: (wanted) =>
        new Promise((resolve) => {
          sent.push(wanted);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    toggle.press(false);
    expect(toggle.wanted()).toBe(true);
    toggle.press(false);
    expect(toggle.wanted()).toBe(false);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true, false]);
  });

  it("triple press within one round trip sends no second command", async () => {
    const clock = createFakeClock(0);
    const sent: boolean[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    let seq = 1;
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => seq,
      send: (wanted) =>
        new Promise((resolve) => {
          sent.push(wanted);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    toggle.press(false);
    toggle.press(false);
    toggle.press(false);
    expect(toggle.wanted()).toBe(true);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true]);
    // Redundant follow-up was dropped as equal — hold must clear after a newer snapshot.
    expect(toggle.wanted()).toBe(true);
    seq = 2;
    toggle.onSnapshotSeq(seq);
    expect(toggle.wanted()).toBeUndefined();
  });

  it("aria-pressed follows the shown wanted state across a double press", async () => {
    const clock = createFakeClock(0);
    let resolveAck: ((ok: boolean) => void) | undefined;
    const pressed: boolean[] = [];
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => 1,
      send: () =>
        new Promise((resolve) => {
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    const confirmed = false;
    const shown = (): boolean => toggle.wanted() ?? confirmed;
    toggle.press(confirmed);
    pressed.push(shown());
    toggle.press(confirmed);
    pressed.push(shown());
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    pressed.push(shown());
    expect(pressed).toEqual([true, false, false]);
  });

  it("a snapshot equal to the hold does not clear before ack and newer seq", async () => {
    const clock = createFakeClock(0);
    const resolvers: ((ok: boolean) => void)[] = [];
    let seq = 2;
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => seq,
      send: () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        }),
      onRefusal: (): void => undefined,
    });
    toggle.press(false);
    expect(toggle.wanted()).toBe(true);
    toggle.press(false);
    expect(toggle.wanted()).toBe(false);
    // Echo of the pre-ack off state must not drop the hold.
    toggle.onSnapshotSeq(seq);
    expect(toggle.wanted()).toBe(false);
    resolvers[0]?.(true);
    await Promise.resolve();
    await Promise.resolve();
    // First ack must not confirm the newer "off" hold; second send is in flight.
    expect(toggle.wanted()).toBe(false);
    seq = 3;
    toggle.onSnapshotSeq(seq);
    expect(toggle.wanted()).toBe(false);
    resolvers[1]?.(true);
    await Promise.resolve();
    await Promise.resolve();
    seq = 4;
    toggle.onSnapshotSeq(seq);
    expect(toggle.wanted()).toBeUndefined();
  });

  it("refusal clears the hold and announces", async () => {
    const clock = createFakeClock(0);
    const onRefusal = vi.fn();
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => 1,
      send: () => Promise.resolve(false),
      onRefusal,
    });
    toggle.press(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(toggle.wanted()).toBeUndefined();
    expect(onRefusal).toHaveBeenCalledOnce();
  });

  it("press after ack with a stale snapshot sends the restoring command", async () => {
    const clock = createFakeClock(0);
    const sent: boolean[] = [];
    let resolveAck: ((ok: boolean) => void) | undefined;
    const seq = 1;
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => seq,
      send: (wanted) =>
        new Promise((resolve) => {
          sent.push(wanted);
          resolveAck = resolve;
        }),
      onRefusal: (): void => undefined,
    });
    toggle.press(false);
    expect(toggle.wanted()).toBe(true);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true]);
    // Snapshot still reports off; confirmed state is the accepted "on".
    toggle.press(false);
    expect(toggle.wanted()).toBe(false);
    resolveAck?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true, false]);
  });

  it("double press keeps aria-pressed through the echo of the first command", async () => {
    const clock = createFakeClock(0);
    const sent: boolean[] = [];
    let resolveFirst: ((ok: boolean) => void) | undefined;
    let resolveSecond: ((ok: boolean) => void) | undefined;
    let seq = 1;
    const pressed: boolean[] = [];
    const toggle = createPendingToggle({
      clock,
      snapshotSeq: () => seq,
      send: (wanted) =>
        new Promise((resolve) => {
          sent.push(wanted);
          if (sent.length === 1) {
            resolveFirst = resolve;
          } else {
            resolveSecond = resolve;
          }
        }),
      onRefusal: (): void => undefined,
    });
    const shown = (): boolean => toggle.wanted() ?? false;
    toggle.press(false);
    pressed.push(shown());
    toggle.press(false);
    pressed.push(shown());
    resolveFirst?.(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(sent).toEqual([true, false]);
    seq = 2;
    // Echo of the first "on" must not clear the "off" hold still in flight.
    toggle.onSnapshotSeq(seq);
    pressed.push(shown());
    expect(pressed).toEqual([true, false, false]);
    resolveSecond?.(true);
    await Promise.resolve();
    await Promise.resolve();
    seq = 3;
    toggle.onSnapshotSeq(seq);
    pressed.push(shown());
    expect(pressed).toEqual([true, false, false, false]);
    expect(toggle.wanted()).toBeUndefined();
  });
});
