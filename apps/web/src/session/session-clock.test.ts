import { createSignal } from "solid-js";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { createSessionClock } from "./session-clock.js";

describe("session clock", () => {
  it("tells the base time plus the offset", () => {
    const base = createFakeClock(1000);
    const [offset] = createSignal(4000);
    expect(createSessionClock(base, offset).now()).toBe(5000);
  });

  it("follows the base clock", () => {
    const base = createFakeClock(0);
    const [offset] = createSignal(250);
    const clock = createSessionClock(base, offset);
    base.advanceBy(60);
    expect(clock.now()).toBe(310);
  });

  it("uses a new offset at once", () => {
    const base = createFakeClock(0);
    const [offset, setOffset] = createSignal(100);
    const clock = createSessionClock(base, offset);
    expect(clock.now()).toBe(100);
    setOffset(180);
    expect(clock.now()).toBe(180);
  });

  it("never goes backwards when the offset gets smaller", () => {
    const base = createFakeClock(0);
    const [offset, setOffset] = createSignal(100);
    const clock = createSessionClock(base, offset);
    base.advanceBy(50);
    expect(clock.now()).toBe(150);
    setOffset(40);
    expect(clock.now()).toBe(150);
    base.advanceBy(10);
    expect(clock.now()).toBe(150);
    base.advanceBy(100);
    expect(clock.now()).toBe(200);
  });

  it("runs timers on the base clock, so delays are not shifted by the offset", () => {
    const base = createFakeClock(0);
    const [offset] = createSignal(9000);
    const clock = createSessionClock(base, offset);
    const fired: number[] = [];
    clock.setTimeout(() => {
      fired.push(clock.now());
    }, 100);
    base.advanceBy(99);
    expect(fired).toEqual([]);
    base.advanceBy(1);
    expect(fired).toEqual([9100]);
  });

  it("cancels timeouts and intervals on the base clock", () => {
    const base = createFakeClock(0);
    const [offset] = createSignal(0);
    const clock = createSessionClock(base, offset);
    let calls = 0;
    const timeout = clock.setTimeout(() => {
      calls += 100;
    }, 10);
    clock.clearTimeout(timeout);
    const interval = clock.setInterval(() => {
      calls += 1;
    }, 10);
    base.advanceBy(25);
    clock.clearInterval(interval);
    base.advanceBy(100);
    expect(calls).toBe(2);
    expect(base.pendingTimerCount()).toBe(0);
  });
});
