import { describe, expect, it } from "vitest";

import { createTestConfig } from "./sweep-fixtures.test-support.js";
import {
  sampleIndexAtOrAfter,
  sampleIndexAtOrBefore,
  sampleTimeMs,
  sweepPeriodMs,
  sweepSpeedPxPerMs,
  valueToY,
  wrap,
  writePositionPx,
} from "./sweep-math.js";

/** Pixels per millimetre of the reference screen: 640 px for 171 mm. */
const PX_PER_MM = 640 / 171;

describe("sweep speed", () => {
  it("L15-SCR-004 sweeps ECG at 25 mm/s, which is about 93.6 px/s", () => {
    const config = createTestConfig({ pxPerMm: PX_PER_MM, speedMmPerS: 25 });
    expect(sweepSpeedPxPerMs(config) * 1000).toBeCloseTo(93.6, 1);
  });

  it("L15-SCR-004 sweeps CO2 at 12.5 mm/s, which is about 46.8 px/s", () => {
    const config = createTestConfig({ pxPerMm: PX_PER_MM, speedMmPerS: 12.5 });
    expect(sweepSpeedPxPerMs(config) * 1000).toBeCloseTo(46.8, 1);
  });

  it("L15-SCR-004 gives CO2 exactly half the speed of ECG", () => {
    const ecg = createTestConfig({ pxPerMm: PX_PER_MM, speedMmPerS: 25 });
    const co2 = createTestConfig({ pxPerMm: PX_PER_MM, speedMmPerS: 12.5 });
    expect(sweepSpeedPxPerMs(co2) * 2).toBeCloseTo(sweepSpeedPxPerMs(ecg), 12);
  });

  it("takes one sweep period to cross the rectangle", () => {
    const config = createTestConfig();
    expect(sweepPeriodMs(config)).toBeCloseTo(4000, 9);
  });
});

describe("write position", () => {
  const config = createTestConfig();

  it("is at the left edge at the origin", () => {
    expect(writePositionPx(config, 1000)).toBe(0);
  });

  it("moves speed times elapsed time (0.05 px/ms here)", () => {
    expect(writePositionPx(config, 1000 + 1000)).toBeCloseTo(50, 9);
    expect(writePositionPx(config, 1000 + 3999)).toBeCloseTo(199.95, 9);
  });

  it("wraps to the left edge after one sweep", () => {
    expect(writePositionPx(config, 1000 + 4000)).toBeCloseTo(0, 9);
    expect(writePositionPx(config, 1000 + 4400)).toBeCloseTo(20, 9);
    expect(writePositionPx(config, 1000 + 9000)).toBeCloseTo(50, 9);
  });

  it("stays within 0..width for times before the origin", () => {
    expect(writePositionPx(config, 1000 - 400)).toBeCloseTo(180, 9);
    expect(writePositionPx(config, 1000 - 4000)).toBeCloseTo(0, 9);
  });

  it("wrap never returns a negative remainder", () => {
    expect(wrap(-1, 200)).toBe(199);
    expect(wrap(0, 200)).toBe(0);
    expect(wrap(200, 200)).toBe(0);
    expect(wrap(399.5, 200)).toBeCloseTo(199.5, 9);
  });
});

describe("sample grid", () => {
  it("maps times on the grid to their own index", () => {
    expect(sampleIndexAtOrBefore(1000, 250)).toBe(250);
    expect(sampleIndexAtOrAfter(1000, 250)).toBe(250);
  });

  it("rounds times between samples down for before and up for after", () => {
    expect(sampleIndexAtOrBefore(1003.9, 250)).toBe(250);
    expect(sampleIndexAtOrAfter(1000.1, 250)).toBe(251);
    expect(sampleIndexAtOrBefore(1004, 250)).toBe(251);
  });

  it("is not thrown off by floating point error on grid times", () => {
    expect(sampleIndexAtOrBefore(0.3 * 1000, 10)).toBe(3);
    expect(sampleIndexAtOrAfter(0.3 * 1000, 10)).toBe(3);
    expect(sampleIndexAtOrBefore(sampleTimeMs(333, 150), 150)).toBe(333);
    expect(sampleIndexAtOrAfter(sampleTimeMs(333, 150), 150)).toBe(333);
  });

  it("gives the time of an index", () => {
    expect(sampleTimeMs(250, 250)).toBe(1000);
    expect(sampleTimeMs(3, 250)).toBe(12);
  });
});

describe("value mapping", () => {
  const config = createTestConfig();

  it("puts zero on the baseline, moved by the rectangle top", () => {
    expect(valueToY(config, 0)).toBe(50);
  });

  it("moves positive values up and negative values down by the gain", () => {
    expect(valueToY(config, 1)).toBe(38);
    expect(valueToY(config, -1)).toBe(62);
  });

  it("clamps at the top and bottom of the channel", () => {
    expect(valueToY(config, 100)).toBe(22);
    expect(valueToY(config, -100)).toBe(78);
  });

  it("reaches the clamp exactly at its boundary and not one step before", () => {
    // 28 px of travel up (baseline 30, minY 2) at 12 px per unit is 28 / 12 units.
    expect(valueToY(config, 28 / 12)).toBeCloseTo(22, 9);
    expect(valueToY(config, 27.9 / 12)).toBeCloseTo(22.1, 9);
    expect(valueToY(config, 28.1 / 12)).toBe(22);
  });
});
