import { describe, expect, it } from "vitest";

import { DOUBLE_TAP_MS, createTapGuard } from "./tap-guard.js";

describe("createTapGuard", () => {
  it("accepts the first tap and ignores the same button until 500 ms have passed", () => {
    let now = 1_000;
    const guard = createTapGuard(() => now);
    expect(DOUBLE_TAP_MS).toBe(500);
    expect(guard.accept("a")).toBe(true);
    now += 499;
    expect(guard.accept("a")).toBe(false);
    now += 1;
    expect(guard.accept("a")).toBe(true);
  });

  it("measures the window from the last accepted tap, not from an ignored one", () => {
    let now = 0;
    const guard = createTapGuard(() => now);
    expect(guard.accept("a")).toBe(true);
    now = 400;
    expect(guard.accept("a")).toBe(false);
    now = 600;
    expect(guard.accept("a")).toBe(true);
  });

  it("keeps a window for each button", () => {
    const guard = createTapGuard(() => 0);
    expect(guard.accept("a")).toBe(true);
    expect(guard.accept("b")).toBe(true);
    expect(guard.accept("a")).toBe(false);
  });

  it("accepts a tap when the clock went back", () => {
    let now = 5_000;
    const guard = createTapGuard(() => now);
    expect(guard.accept("a")).toBe(true);
    now = 4_000;
    expect(guard.accept("a")).toBe(true);
  });
});
