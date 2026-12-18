import { describe, expect, it } from "vitest";

import * as kernel from "@openresus/kernel";

import * as sdk from "../index.js";

import type { Clock, FakeClock, Rng } from "../index.js";

describe("kernel re-exports", () => {
  it("re-exports createFakeClock and createSeededRng as the same functions", () => {
    expect(sdk.createFakeClock).toBe(kernel.createFakeClock);
    expect(sdk.createSeededRng).toBe(kernel.createSeededRng);
  });

  it("exports the Clock, FakeClock and Rng types that the kernel implementations satisfy", () => {
    const fake: FakeClock = sdk.createFakeClock(5);
    const clock: Clock = fake;
    const rng: Rng = sdk.createSeededRng(7);
    fake.advanceBy(10);
    expect(clock.now()).toBe(15);
    expect(rng.next()).toBe(sdk.createSeededRng(7).next());
  });
});
