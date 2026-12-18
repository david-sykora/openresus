import { describe, expect, it } from "vitest";

import { filledBoxOf, freshSync, isQrsDetected } from "./sync-model.js";

import type { SyncMode, SyncState } from "./sync-model.js";

function stateOf(mode: SyncMode, lastQrsAtMs?: number): SyncState {
  return { mode, lastQrsAtMs };
}

describe("the sync state", () => {
  it("C3-SYN-015 SY21 starts with Auto Sync and no QRS", () => {
    expect(freshSync()).toEqual({ mode: "autoSync", lastQrsAtMs: undefined });
  });
});

describe("QRS complexes are detected", () => {
  it("C3-SYN-006 OQ-708 while the latest QRS is less than 2 s old on a valid ECG", () => {
    const state = stateOf("sync", 10_000);
    expect(isQrsDetected(state, true, 10_000)).toBe(true);
    expect(isQrsDetected(state, true, 11_999)).toBe(true);
    expect(isQrsDetected(state, true, 12_000)).toBe(false);
  });

  it("C3-SYN-006 OQ-708 never without a QRS or without a valid ECG", () => {
    expect(isQrsDetected(stateOf("sync"), true, 5000)).toBe(false);
    expect(isQrsDetected(stateOf("sync", 5000), false, 5000)).toBe(false);
  });
});

describe("the filled box of the indicator", () => {
  it.each([
    // mode, valid ECG, QRS age in ms (undefined: no QRS), the filled box
    ["async", true, undefined, "async"],
    ["async", true, 100, "async"],
    ["async", false, undefined, "none"],
    ["sync", true, 100, "sync"],
    ["sync", true, 1999, "sync"],
    ["sync", true, 2000, "none"],
    ["sync", true, undefined, "none"],
    ["sync", false, 100, "none"],
    ["autoSync", true, 100, "sync"],
    ["autoSync", true, 2000, "async"],
    ["autoSync", true, undefined, "async"],
    ["autoSync", false, 100, "none"],
    ["autoSync", false, undefined, "none"],
  ] as const)(
    "C3-SYN-006 OQ-708 %s mode, valid ECG %s, QRS age %s fills %s",
    (mode, valid, age, box) => {
      const state = stateOf(mode, age === undefined ? undefined : 50_000 - age);
      expect(filledBoxOf(state, valid, 50_000)).toBe(box);
    },
  );
});
