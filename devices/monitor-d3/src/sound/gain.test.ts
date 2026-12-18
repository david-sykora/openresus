import { describe, expect, it } from "vitest";

import { MAXIMUM_GAIN, gainOfVolume } from "./gain.js";

describe("MonitorD3 volume to gain", () => {
  it("D3-SND-018 maps a step n of 0..10 to n / 10: 0 is silent, 1 is 0.1, 10 is 1.0", () => {
    expect(gainOfVolume(0)).toBe(0);
    expect(gainOfVolume(1)).toBeCloseTo(0.1, 12);
    expect(gainOfVolume(2)).toBeCloseTo(0.2, 12);
    expect(gainOfVolume(5)).toBeCloseTo(0.5, 12);
    expect(gainOfVolume(10)).toBe(1);
    expect(MAXIMUM_GAIN).toBe(1);
  });

  it("D3-SND-018 maps the three steps High to 1.0, Med to 0.6 and Low to 0.3", () => {
    expect(gainOfVolume("high")).toBe(1);
    expect(gainOfVolume("med")).toBe(0.6);
    expect(gainOfVolume("low")).toBe(0.3);
  });

  it("D3-SND-018 holds a step outside 0..10 at the nearest end", () => {
    expect(gainOfVolume(-1)).toBe(0);
    expect(gainOfVolume(11)).toBe(1);
  });
});
