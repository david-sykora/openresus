import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import {
  ClockRateLimitStore,
  createClockStoreConstructor,
  MAX_TRACKED_CLIENTS,
} from "./rate-limit.js";

import type { RateCount } from "./rate-limit.js";

const WINDOW_MS = 1000;
const MAX_REQUESTS = 10;

function count(store: ClockRateLimitStore, key: string): RateCount | undefined {
  let result: RateCount | undefined;
  store.incr(
    key,
    (error, value) => {
      expect(error).toBeNull();
      result = value;
    },
    WINDOW_MS,
  );
  return result;
}

describe("ClockRateLimitStore", () => {
  it("counts requests of a key within a window and reports the time left", () => {
    const clock = createFakeClock(5000);
    const store = new ClockRateLimitStore(clock);
    expect(count(store, "a")).toEqual({ current: 1, ttl: 1000 });
    clock.advanceBy(250);
    expect(count(store, "a")).toEqual({ current: 2, ttl: 750 });
    expect(count(store, "a")).toEqual({ current: 3, ttl: 750 });
  });

  it("starts a new window exactly when the old one is over", () => {
    const clock = createFakeClock(0);
    const store = new ClockRateLimitStore(clock);
    count(store, "a");
    clock.advanceBy(WINDOW_MS - 1);
    expect(count(store, "a")?.current).toBe(2);
    clock.advanceBy(1);
    expect(count(store, "a")).toEqual({ current: 1, ttl: 1000 });
  });

  it("keeps the keys apart", () => {
    const store = new ClockRateLimitStore(createFakeClock(0));
    count(store, "a");
    count(store, "a");
    expect(count(store, "b")?.current).toBe(1);
  });

  it("gives each child store its own counters on the same clock", () => {
    const clock = createFakeClock(0);
    const parent = new ClockRateLimitStore(clock);
    count(parent, "a");
    const child = parent.child();
    expect(child).toBeInstanceOf(ClockRateLimitStore);
    expect(child).not.toBe(parent);
    let seen: RateCount | undefined;
    child.incr("a", (_error, value) => (seen = value), WINDOW_MS, MAX_REQUESTS);
    expect(seen?.current).toBe(1);
  });

  it("builds a constructor bound to the clock that the plugin can call with options", () => {
    const clock = createFakeClock(0);
    const Store = createClockStoreConstructor(clock);
    const store = new Store({});
    let seen: RateCount | undefined;
    store.incr("a", (_error, value) => (seen = value), WINDOW_MS, MAX_REQUESTS);
    expect(seen).toEqual({ current: 1, ttl: 1000 });
  });

  it("forgets expired clients first when it is full", () => {
    const clock = createFakeClock(0);
    const store = new ClockRateLimitStore(clock);
    for (let index = 0; index < MAX_TRACKED_CLIENTS; index += 1) {
      count(store, `client-${String(index)}`);
    }
    clock.advanceBy(WINDOW_MS);
    count(store, "newcomer");
    expect(count(store, "client-0")?.current).toBe(1);
    expect(count(store, "newcomer")?.current).toBe(2);
  });

  it("forgets the oldest client when it is full of live clients", () => {
    const clock = createFakeClock(0);
    const store = new ClockRateLimitStore(clock);
    for (let index = 0; index < MAX_TRACKED_CLIENTS; index += 1) {
      count(store, `client-${String(index)}`);
    }
    count(store, "newcomer");
    expect(count(store, "client-1")?.current).toBe(2);
    expect(count(store, "client-0")?.current).toBe(1);
  });
});
