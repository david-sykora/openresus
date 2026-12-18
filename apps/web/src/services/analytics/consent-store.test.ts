import { describe, expect, it } from "vitest";

import {
  TEST_NOW_MS,
  createMemoryStore,
  createMovableWallClock,
} from "./analytics.test-support.js";
import {
  REPLAY_CONSENT_KEY,
  clearReplayChoice,
  REPLAY_CONSENT_MAX_AGE_MS,
  readReplayChoice,
  writeReplayChoice,
} from "./consent-store.js";

const DAY_MS = 24 * 60 * 60 * 1000;

describe("the replay consent store", () => {
  it("AR-02 holds no choice and writes nothing before the visitor uses the switch", () => {
    const store = createMemoryStore();
    expect(readReplayChoice(store, createMovableWallClock())).toBeUndefined();
    expect(store.writes).toEqual([]);
  });

  it("AR-03 stores the choice with the time and reads it back", () => {
    const store = createMemoryStore();
    const clock = createMovableWallClock();
    expect(writeReplayChoice(store, clock, "granted")).toBe(true);
    expect(JSON.parse(store.values.get(REPLAY_CONSENT_KEY) ?? "null")).toEqual({
      choice: "granted",
      atMs: TEST_NOW_MS,
    });
    expect(readReplayChoice(store, clock)).toBe("granted");
    writeReplayChoice(store, clock, "denied");
    expect(readReplayChoice(store, clock)).toBe("denied");
  });

  it("AR-03 keeps a refusal for 365 days and forgets it at the 365th day", () => {
    const store = createMemoryStore();
    const clock = createMovableWallClock();
    writeReplayChoice(store, clock, "denied");
    expect(REPLAY_CONSENT_MAX_AGE_MS).toBe(365 * DAY_MS);
    clock.advanceBy(REPLAY_CONSENT_MAX_AGE_MS - 1);
    expect(readReplayChoice(store, clock)).toBe("denied");
    clock.advanceBy(1);
    expect(readReplayChoice(store, clock)).toBeUndefined();
  });

  it("AR-03 treats a choice from the future (a clock that went back) as no choice", () => {
    const store = createMemoryStore();
    const clock = createMovableWallClock();
    writeReplayChoice(store, clock, "granted");
    const earlier = createMovableWallClock(TEST_NOW_MS - 1);
    expect(readReplayChoice(store, earlier)).toBeUndefined();
  });

  it.each([
    ["text that is not JSON", "granted"],
    ["JSON of another shape", '"granted"'],
    ["an unknown choice", `{"choice":"maybe","atMs":${String(TEST_NOW_MS)}}`],
    ["a missing time", '{"choice":"granted"}'],
    ["a time that is not a whole number", `{"choice":"granted","atMs":${String(TEST_NOW_MS)}.5}`],
    ["a negative time", '{"choice":"granted","atMs":-1}'],
    ["an unknown field", `{"choice":"granted","atMs":${String(TEST_NOW_MS)},"x":1}`],
  ])("AR-03 treats %s as no choice", (_label, stored) => {
    const store = createMemoryStore();
    store.values.set(REPLAY_CONSENT_KEY, stored);
    expect(readReplayChoice(store, createMovableWallClock())).toBeUndefined();
  });

  it("AR-03 survives a blocked storage: no choice is read and a write reports failure", () => {
    const store = createMemoryStore();
    store.blocked = true;
    expect(readReplayChoice(store, createMovableWallClock())).toBeUndefined();
    expect(writeReplayChoice(store, createMovableWallClock(), "granted")).toBe(false);
  });

  it("AR-03 removes the stored refusal", () => {
    const store = createMemoryStore();
    const clock = createMovableWallClock();
    writeReplayChoice(store, clock, "denied");
    expect(clearReplayChoice(store, clock)).toBe(true);
    expect(store.values.has(REPLAY_CONSENT_KEY)).toBe(false);
    expect(readReplayChoice(store, clock)).toBeUndefined();
  });

  it("AR-03 writes a granted, which reads as on, where the store cannot delete", () => {
    const clock = createMovableWallClock();
    const values = new Map<string, string>([[REPLAY_CONSENT_KEY, "denied"]]);
    const store = {
      getItem: (key: string): string | null => values.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        values.set(key, value);
      },
    };
    expect(clearReplayChoice(store, clock)).toBe(true);
    expect(readReplayChoice(store, clock)).toBe("granted");
  });

  it("AR-03 reports failure when a blocked storage cannot be cleared", () => {
    const store = createMemoryStore();
    store.blocked = true;
    expect(clearReplayChoice(store, createMovableWallClock())).toBe(false);
  });
});
