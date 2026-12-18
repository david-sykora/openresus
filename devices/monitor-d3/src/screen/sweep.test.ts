import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import {
  disconnectedDash,
  planSweep,
  sweepPeriodMs,
  sweepSpeedPxPerMs,
  writePositionPx,
} from "@openresus/device-sdk/sweep";
import type {
  EraseCommand,
  FillCommand,
  SweepConfig,
  SweepMarkerSource,
} from "@openresus/device-sdk/sweep";

import { boxOf } from "./layout.js";
import { FULL } from "./screen.test-support.js";
import { baselineOffsetOf, restLineOffsetOf, sweepConfigOf } from "./sweep.js";
import {
  ERASE_GAP_PX,
  PX_PER_MM,
  TRACE_BAND_LEFT,
  TRACE_BAND_RIGHT,
  TRACE_BAND_WIDTH,
} from "./wave-layout.js";

import type { SweepSpec } from "./sweep.js";

/** The row of wave 1 in Monitor mode, y 47..175, with the ECG colour. */
const WAVE1: SweepSpec = {
  box: boxOf(0, 47, 533, 175),
  kind: "ecg1",
  speedMmPerS: 25,
  originMs: 0,
  colour: FULL.ecg,
};

/** The pleth row y 176..305. */
const PLETH: SweepSpec = {
  ...WAVE1,
  box: boxOf(0, 176, 533, 305),
  kind: "pleth",
  colour: FULL.spo2,
};

/** The CO2 row y 306..424 at 6.25 mm/s. */
const CO2: SweepSpec = {
  ...WAVE1,
  box: boxOf(0, 306, 533, 424),
  kind: "co2",
  speedMmPerS: 6.25,
  colour: FULL.co2,
};

/** The erase commands of a frame after the first. */
function erasesOf(config: SweepConfig, firstMs: number, nowMs: number): readonly EraseCommand[] {
  const first = planSweep(config, undefined, firstMs);
  return planSweep(config, first.state, nowMs).commands.filter(
    (command): command is EraseCommand => command.kind === "erase",
  );
}

describe("MonitorD3 sweep configuration", () => {
  it("D3-SCR-002 the speeds follow pxPerMm 5.25: 50 mm/s is 262.5 px/s, 25 131.25, 12.5 65.6 and 6.25 32.8", () => {
    const speeds = ([6.25, 12.5, 25, 50] as const).map(
      (speedMmPerS) => sweepSpeedPxPerMs(sweepConfigOf({ ...WAVE1, speedMmPerS })) * 1000,
    );
    expect(speeds[0]).toBeCloseTo(32.8, 1);
    expect(speeds[1]).toBeCloseTo(65.6, 1);
    expect(speeds[2]).toBe(131.25);
    expect(speeds[3]).toBe(262.5);
    expect(sweepConfigOf(WAVE1).pxPerMm).toBe(PX_PER_MM);
  });

  it("D3-SCR-004 D3-SCR-012 the canvas of a row is the trace band x 12..524 and exactly the height of the row, never a viewport size", () => {
    expect([TRACE_BAND_LEFT, TRACE_BAND_RIGHT, TRACE_BAND_WIDTH]).toEqual([12, 524, 513]);
    expect(sweepConfigOf(WAVE1).rect).toEqual({ x: 12, y: 47, width: 513, height: 129 });
    expect(sweepConfigOf(PLETH).rect).toEqual({ x: 12, y: 176, width: 513, height: 130 });
    expect(sweepConfigOf(CO2).rect).toEqual({ x: 12, y: 306, width: 513, height: 119 });
    expect(sweepConfigOf({ ...WAVE1, box: boxOf(0, 47, 533, 161) }).rect.height).toBe(115);
  });

  it("D3-SCR-033 D3-SCR-034 the baseline of an ECG or pleth row is its vertical centre, the zero line of a CO2 row is at row bottom - 13 (OQ-2408)", () => {
    expect(baselineOffsetOf(115)).toBe(57);
    expect(baselineOffsetOf(130)).toBe(64);
    expect(sweepConfigOf({ ...WAVE1, box: boxOf(0, 47, 533, 161) }).mapping.baselineY + 47).toBe(
      104,
    );
    expect(sweepConfigOf(CO2).mapping.baselineY + 306).toBe(411);
    expect(restLineOffsetOf("co2", 119)).toBe(105);
    expect(sweepConfigOf(WAVE1).mapping).toMatchObject({ minY: 0, maxY: 128 });
  });

  it("D3-SCR-035 D3-SCR-036 D3-ECG-027 OQ-2414 an ECG row is never disconnected: its dashed line is written from the write position on by the ECG canvas, 13 px dash, 13 px gap, 2 px, in the ECG colour", () => {
    const config = sweepConfigOf(WAVE1);
    expect(config.disconnected).toBe(false);
    expect(config.baseline).toEqual({ dash: disconnectedDash, lineWidth: 2, colour: FULL.ecg });
    expect(disconnectedDash).toEqual({ dashPx: 13, gapPx: 13 });
    expect(config.mapping.baselineY).toBe(64);
  });

  it("D3-ECG-021 an ECG row takes its sampler and its px per mV: the mapping gain is the px per mV of the gain in use", () => {
    const sample = (): readonly number[] => [1, 2];
    const config = sweepConfigOf({ ...WAVE1, sample, pxPerMv: 105 });
    expect(config.sample).toBe(sample);
    expect(config.mapping.gainPxPerUnit).toBe(105);
  });

  it("D3-SCR-035 D3-SCR-036 a pleth row writes a flat line at its baseline and a CO2 row a flat line at its zero line, 2 px in their colours", () => {
    for (const spec of [PLETH, CO2]) {
      const config = sweepConfigOf(spec);
      expect(config.disconnected).toBe(false);
      expect(config.sample(0, 5)).toEqual([0, 0, 0, 0, 0]);
      expect(config.lineWidth).toBe(2);
      expect(config.colour).toBe(spec.colour);
    }
    const plan = planSweep(sweepConfigOf(CO2), undefined, 2000);
    const polyline = plan.commands.find((command) => command.kind === "polyline");
    expect(polyline).toMatchObject({ lineWidth: 2, colour: FULL.co2 });
    expect(
      polyline?.kind === "polyline" ? new Set(polyline.points.map((point) => point.y)) : undefined,
    ).toEqual(new Set([306 + 105]));
  });
});

describe("MonitorD3 sweep position", () => {
  it("D3-SCR-117 D3-SCR-118 the write position is x 12 + ((t - t0) x v) mod 513: x 12 at t0, 131.25 px per second, back to x 12 after 513 / 131.25 s", () => {
    const config = sweepConfigOf(WAVE1);
    expect(TRACE_BAND_LEFT + writePositionPx(config, 0)).toBe(12);
    expect(TRACE_BAND_LEFT + writePositionPx(config, 1000)).toBeCloseTo(12 + 131.25, 6);
    const period = sweepPeriodMs(config);
    expect(period).toBeCloseTo(3908.57, 1);
    expect(writePositionPx(config, period)).toBeCloseTo(0, 6);
    expect(TRACE_BAND_LEFT + writePositionPx(config, period + 1000)).toBeCloseTo(12 + 131.25, 6);
  });

  it("D3-SCR-117 the write position wraps at x 524 to x 12: just before the period it is at the right edge of the band, just after at the left", () => {
    const config = sweepConfigOf(WAVE1);
    const period = sweepPeriodMs(config);
    expect(TRACE_BAND_LEFT + writePositionPx(config, period - 1)).toBeGreaterThan(524.5);
    expect(TRACE_BAND_LEFT + writePositionPx(config, period + 1)).toBeLessThan(12.2);
  });

  it("D3-SCR-117 an erase gap of 8 px lies ahead of the write position and shows the background", () => {
    expect(ERASE_GAP_PX).toBe(8);
    const config = sweepConfigOf(PLETH);
    expect(config.eraseGapPx).toBe(8);
    const [erase] = erasesOf(config, 1000, 1100);
    expect(erase?.x).toBeCloseTo(12 + writePositionPx(config, 1000) + 8, 6);
    expect((erase?.x ?? 0) + (erase?.width ?? 0)).toBeCloseTo(
      12 + writePositionPx(config, 1100) + 8,
      6,
    );
  });

  it("D3-SCR-117 the rows are independent: each has its own speed and its own write position", () => {
    const ecg = sweepConfigOf(WAVE1);
    const co2 = sweepConfigOf(CO2);
    expect(writePositionPx(ecg, 1000)).toBeCloseTo(131.25, 6);
    expect(writePositionPx(co2, 1000)).toBeCloseTo(32.8125, 6);
  });

  it("D3-SCR-118 D3-SCR-005 the write position is a function of the clock time and the origin only: the same position at the same time for any frame schedule", () => {
    const config = sweepConfigOf({ ...PLETH, originMs: 700 });
    const clock = createFakeClock(0);
    let previous = planSweep(config, undefined, 700);
    for (let step = 0; step < 100; step += 1) {
      clock.advanceBy(37);
      previous = planSweep(config, previous.state, 700 + clock.now());
    }
    const direct = planSweep(config, undefined, 700 + 3700);
    expect(previous.state.nowMs).toBe(direct.state.nowMs);
    expect(previous.state.lastIndex).toBe(direct.state.lastIndex);
    expect(writePositionPx(config, 700 + 3700)).toBeCloseTo((3700 * 131.25) / 1000 - 0, 5);
  });

  it("D3-SCR-118 t0 at the switch-on turn and at a mode entry: the position at a time is measured from the origin the machine gives, so a row created later starts at x 12", () => {
    const atSwitchOn = sweepConfigOf({ ...PLETH, originMs: 0 });
    const atModeEntry = sweepConfigOf({ ...PLETH, originMs: 10_000 });
    expect(writePositionPx(atSwitchOn, 10_000)).toBeCloseTo(1312.5 % 513, 4);
    expect(writePositionPx(atModeEntry, 10_000)).toBe(0);
    expect(writePositionPx(atModeEntry, 10_000 + 2000)).toBeCloseTo(262.5, 6);
  });

  it("D3-SCR-020 OQ-2414 a row that changes its height keeps its write position: the new configuration has the same origin and speed, only the rectangle changes", () => {
    const before = sweepConfigOf({ ...PLETH, box: boxOf(0, 176, 533, 305), originMs: 2000 });
    const after = sweepConfigOf({ ...PLETH, box: boxOf(0, 176, 533, 190), originMs: 2000 });
    expect(after).not.toBe(before);
    expect(after.rect.height).toBe(15);
    expect(writePositionPx(after, 5000)).toBe(writePositionPx(before, 5000));
    const first = planSweep(before, undefined, 5000);
    const again = planSweep(after, undefined, 5000);
    expect(again.commands[0]).toMatchObject({ kind: "erase", height: 15 });
    expect(first.commands[0]).toMatchObject({ kind: "erase", height: 130 });
  });
});

describe("MonitorD3 sweep markers", () => {
  /** A test marker source: a vertical line of the marker colour at time 1000 ms. */
  const MARKERS: SweepMarkerSource = (fromMs, toMs) =>
    fromMs <= 1000 && 1000 < toMs
      ? [
          {
            atMs: 1000,
            glyph: { kind: "verticalLine", heightPx: 20, centredOnTrace: true },
            colour: FULL.marker,
          },
        ]
      : [];

  it("D3-SCR-037 a pace or R-wave marker is drawn in the marker token at the write position of its time and is erased by the sweep like the trace", () => {
    const config = sweepConfigOf({ ...PLETH, markers: MARKERS });
    expect(config.markers).toBe(MARKERS);
    const plan = planSweep(config, undefined, 1500);
    const fills = plan.commands.filter(
      (command): command is FillCommand => command.kind === "fill",
    );
    expect(fills).toHaveLength(1);
    expect(fills[0]?.colour).toBe(FULL.marker);
    const xs = fills[0]?.points.map((point) => point.x) ?? [];
    const expected = 12 + 1000 * 0.13125;
    expect(Math.min(...xs)).toBeGreaterThan(expected - 3);
    expect(Math.max(...xs)).toBeLessThan(expected + 3);
    for (const x of xs) {
      expect(x).toBeGreaterThanOrEqual(12);
      expect(x).toBeLessThanOrEqual(525);
    }
    const later = planSweep(config, undefined, sweepPeriodMs(config) + 2500);
    expect(later.commands.some((command) => command.kind === "fill")).toBe(false);
  });

  it("D3-SCR-037 a row without markers is configured without a marker source", () => {
    expect(sweepConfigOf(WAVE1).markers).toBeUndefined();
  });
});
