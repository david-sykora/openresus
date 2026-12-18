import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";

import { COALESCE_MS, Coalescer } from "./coalescer.js";
import { ContextCell } from "./training-context.js";

import type { CoalescedEvent, TrackedEvent } from "./coalescer.js";

const CELL = new ContextCell("instructor", "ref", true);

function event(name: string, rate: number): TrackedEvent {
  return { name, properties: { rateBpm: rate }, cell: CELL };
}

interface Setup {
  readonly sent: CoalescedEvent[];
  readonly clock: FakeClock;
  readonly coalescer: Coalescer;
}

function setup(): Setup {
  const clock = createFakeClock(0);
  const sent: CoalescedEvent[] = [];
  const coalescer = new Coalescer(clock, (coalesced) => {
    sent.push(coalesced);
  });
  return { sent, clock, coalescer };
}

describe("the coalescer", () => {
  it("AE-06 sends a fader drag as one event with the last properties and the count, 1000 ms after the last event", () => {
    const { sent, clock, coalescer } = setup();
    for (let step = 0; step < 5; step += 1) {
      coalescer.add(event("instructor:setVitals", 100 + step));
      clock.advanceBy(300);
    }
    expect(sent).toEqual([]);
    clock.advanceBy(COALESCE_MS - 300 - 1);
    expect(sent).toEqual([]);
    clock.advanceBy(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      name: "instructor:setVitals",
      properties: { rateBpm: 104 },
      count: 5,
    });
  });

  it("AE-06 sends a single event as it is, with a count of one", () => {
    const { sent, clock, coalescer } = setup();
    coalescer.add(event("instructor:startRun", 1));
    clock.advanceBy(COALESCE_MS);
    expect(sent.map((item) => item.count)).toEqual([1]);
  });

  it("AE-06 starts a new group when the window has passed", () => {
    const { sent, clock, coalescer } = setup();
    coalescer.add(event("a", 1));
    clock.advanceBy(COALESCE_MS);
    coalescer.add(event("a", 2));
    clock.advanceBy(COALESCE_MS);
    expect(sent.map((item) => [item.properties, item.count])).toEqual([
      [{ rateBpm: 1 }, 1],
      [{ rateBpm: 2 }, 1],
    ]);
  });

  it("AE-06 never joins different names and keeps the order of their first events", () => {
    const { sent, clock, coalescer } = setup();
    coalescer.add(event("a", 1));
    clock.advanceBy(100);
    coalescer.add(event("b", 1));
    clock.advanceBy(100);
    coalescer.add(event("a", 2));
    clock.advanceBy(COALESCE_MS - 101);
    expect(sent).toEqual([]);
    // The group of `b` is due first; `a` began before it, so it goes out first.
    clock.advanceBy(1);
    expect(sent.map((item) => [item.name, item.count])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
    clock.advanceBy(COALESCE_MS * 2);
    expect(sent).toHaveLength(2);
  });

  it("AE-06 sends the events of two names that are not interleaved as two events in their order", () => {
    const { sent, clock, coalescer } = setup();
    coalescer.add(event("a", 1));
    coalescer.add(event("a", 2));
    coalescer.add(event("b", 1));
    clock.advanceBy(COALESCE_MS);
    expect(sent.map((item) => [item.name, item.count])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
  });

  it("AE-06 flush sends every group at once, in order, and leaves no timer behind", () => {
    const { sent, clock, coalescer } = setup();
    coalescer.add(event("a", 1));
    coalescer.add(event("b", 1));
    coalescer.add(event("a", 2));
    coalescer.flush();
    expect(sent.map((item) => [item.name, item.count])).toEqual([
      ["a", 2],
      ["b", 1],
    ]);
    clock.advanceBy(COALESCE_MS * 3);
    expect(sent).toHaveLength(2);
    coalescer.flush();
    expect(sent).toHaveLength(2);
  });

  it("AE-06 uses the window it was given", () => {
    const clock = createFakeClock(0);
    const sent: CoalescedEvent[] = [];
    const coalescer = new Coalescer(clock, (item) => sent.push(item), 50);
    coalescer.add(event("a", 1));
    clock.advanceBy(49);
    expect(sent).toEqual([]);
    clock.advanceBy(1);
    expect(sent).toHaveLength(1);
  });
});
