import { describe, expect, it } from "vitest";

import { computeUptimeMs } from "./uptime.js";

describe("computeUptimeMs", () => {
  it("is the elapsed time in whole milliseconds", () => {
    expect(computeUptimeMs(1000, 1250)).toBe(250);
  });

  it("is 0 when no time has passed", () => {
    expect(computeUptimeMs(5, 5)).toBe(0);
  });

  it("rounds a fractional elapsed time down", () => {
    expect(computeUptimeMs(1, 1.999)).toBe(0);
    expect(computeUptimeMs(10.5, 12.75)).toBe(2);
  });

  it("never returns a negative value", () => {
    expect(computeUptimeMs(100, 99)).toBe(0);
  });
});
