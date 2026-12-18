import { describe, expect, it } from "vitest";

import { sweepPeriodMs, sweepSpeedPxPerMs, writePositionPx } from "@openresus/device-sdk/sweep";
import type { SweepConfig, SweepSampler } from "@openresus/device-sdk/sweep";
import {
  CAPNOGRAM_SAMPLE_RATE_HZ,
  ECG_SAMPLE_RATE_HZ,
  PLETH_SAMPLE_RATE_HZ,
} from "@openresus/waveforms";

import { LANDSCAPE_LAYOUT, PORTRAIT_LAYOUT } from "./layout.js";
import { regionOf } from "./regions.js";
import { SCREEN_THEME } from "./theme.js";
import {
  CAPNOGRAM_SPEED_MM_PER_S,
  ECG_SPEED_MM_PER_S,
  ERASE_GAP_PX,
  TRACE_LINE_PX,
  mappingOf,
  sampleRateOf,
  speedOf,
  traceConfigOf,
} from "./trace-config.js";

import type { RegionName, StageLayout } from "./layout.js";
import type { TraceKind } from "./trace-config.js";

const SAMPLE: SweepSampler = (_t0Ms, count) => Array.from({ length: count }, () => 0);

/** The three traces with the band of each in a layout. */
const TRACES: readonly (readonly [TraceKind, RegionName, string])[] = [
  ["ecg", "ecg.trace", SCREEN_THEME.ecg],
  ["pleth", "spo2.trace", SCREEN_THEME.spo2],
  ["capnogram", "co2.trace", SCREEN_THEME.co2],
];

const STAGES: readonly (readonly [string, StageLayout])[] = [
  ["landscape", LANDSCAPE_LAYOUT],
  ["portrait", PORTRAIT_LAYOUT],
];

/** The configuration of a trace in a layout. */
function configIn(
  layout: StageLayout,
  kind: TraceKind,
  band: RegionName,
  colour: string,
): SweepConfig {
  return traceConfigOf({
    kind,
    band: regionOf(layout, band),
    pxPerMm: layout.pxPerMm,
    colour,
    originMs: 0,
    disconnected: false,
    sample: SAMPLE,
  });
}

describe("MonitorG1 sweep configuration per stage", () => {
  it("G1-STG-005 each stage states a constant pxPerMm: 6.4 in landscape and 2.3 in portrait", () => {
    expect(LANDSCAPE_LAYOUT.pxPerMm).toBe(6.4);
    expect(PORTRAIT_LAYOUT.pxPerMm).toBe(2.3);
  });

  it.each(STAGES)(
    "G1-STG-005 G1-ECG-005 G1-SPO-002 G1-CO2-002 the %s speeds are the speeds in mm/s times pxPerMm: 25 mm/s for the ECG and the pleth, 12.5 mm/s for the capnogram",
    (_name, layout) => {
      expect(speedOf("ecg")).toBe(ECG_SPEED_MM_PER_S);
      expect(speedOf("pleth")).toBe(25);
      expect(speedOf("capnogram")).toBe(CAPNOGRAM_SPEED_MM_PER_S);
      for (const [kind, band, colour] of TRACES) {
        const config = configIn(layout, kind, band, colour);
        expect(config.pxPerMm).toBe(layout.pxPerMm);
        expect(config.speedMmPerS).toBe(kind === "capnogram" ? 12.5 : 25);
        expect(sweepSpeedPxPerMs(config) * 1000).toBeCloseTo(
          config.speedMmPerS * layout.pxPerMm,
          9,
        );
      }
    },
  );

  it("G1-STG-005 the landscape ECG sweeps at 160 px/s and 64 px per mV, the portrait ECG at 57.5 px/s and 23 px per mV", () => {
    const landscape = configIn(LANDSCAPE_LAYOUT, "ecg", "ecg.trace", SCREEN_THEME.ecg);
    expect(sweepSpeedPxPerMs(landscape) * 1000).toBeCloseTo(160, 9);
    expect(landscape.mapping.gainPxPerUnit).toBeCloseTo(64, 9);
    const portrait = configIn(PORTRAIT_LAYOUT, "ecg", "ecg.trace", SCREEN_THEME.ecg);
    expect(sweepSpeedPxPerMs(portrait) * 1000).toBeCloseTo(57.5, 9);
    expect(portrait.mapping.gainPxPerUnit).toBeCloseTo(23, 9);
  });

  it("G1-STG-006 one trace width is 3.99 s and 7.98 s in landscape and 3.97 s and 7.93 s in portrait: about 4 s for the ECG and the pleth and about 8 s for the capnogram", () => {
    const period = (layout: StageLayout, kind: TraceKind, band: RegionName): number =>
      sweepPeriodMs(configIn(layout, kind, band, "#000000")) / 1000;
    expect(period(LANDSCAPE_LAYOUT, "ecg", "ecg.trace")).toBeCloseTo(3.99, 1);
    expect(period(LANDSCAPE_LAYOUT, "pleth", "spo2.trace")).toBeCloseTo(3.99, 1);
    expect(period(LANDSCAPE_LAYOUT, "capnogram", "co2.trace")).toBeCloseTo(7.98, 1);
    expect(period(PORTRAIT_LAYOUT, "ecg", "ecg.trace")).toBeCloseTo(3.97, 1);
    expect(period(PORTRAIT_LAYOUT, "pleth", "spo2.trace")).toBeCloseTo(3.97, 1);
    expect(period(PORTRAIT_LAYOUT, "capnogram", "co2.trace")).toBeCloseTo(7.93, 1);
    // The capnogram runs at half the speed of the two other traces in both stages.
    for (const [, layout] of STAGES) {
      expect(sweepSpeedPxPerMs(configIn(layout, "capnogram", "co2.trace", "#000000"))).toBeCloseTo(
        sweepSpeedPxPerMs(configIn(layout, "ecg", "ecg.trace", "#000000")) / 2,
        12,
      );
    }
  });

  it.each(STAGES)(
    "G1-ECG-005 G1-SCR-018 OQ-2605 the %s sweeps cover the trace band from its own corner, in the colour of the row, 2.75 px thick, with an erase bar of 12 px",
    (_name, layout) => {
      for (const [kind, band, colour] of TRACES) {
        const region = regionOf(layout, band);
        const config = configIn(layout, kind, band, colour);
        expect(config.rect).toEqual({ x: 0, y: 0, width: region.width, height: region.height });
        expect(config.colour).toBe(colour);
        expect(config.lineWidth).toBe(TRACE_LINE_PX);
        expect(TRACE_LINE_PX).toBe(2.75);
        expect(config.eraseGapPx).toBe(ERASE_GAP_PX);
        expect(ERASE_GAP_PX).toBe(12);
        expect(config.eraseGapPx).toBeGreaterThan(8);
        expect(config.mapping.minY).toBe(0);
        expect(config.mapping.maxY).toBe(region.height);
      }
    },
  );

  it("G1-ECG-005 the ECG baseline is at 60 % of the band height with 10 mm/mV, a sample outside the band is limited to it", () => {
    const mapping = mappingOf("ecg", 134, 6.4);
    expect(mapping.baselineY).toBeCloseTo(80.4, 9);
    expect(mapping.gainPxPerUnit).toBeCloseTo(64, 9);
    expect([mapping.minY, mapping.maxY]).toEqual([0, 134]);
    const portrait = mappingOf("ecg", 58, 2.3);
    expect(portrait.baselineY).toBeCloseTo(34.8, 9);
    expect(portrait.gainPxPerUnit).toBeCloseTo(23, 9);
  });

  it("G1-SPO-002 the pleth has its baseline at 82 % and its peak (the sample 1) at 16 % of the band height", () => {
    for (const height of [106, 57]) {
      const mapping = mappingOf("pleth", height, 6.4);
      expect(mapping.baselineY).toBeCloseTo(0.82 * height, 9);
      expect(mapping.baselineY - 1 * mapping.gainPxPerUnit).toBeCloseTo(0.16 * height, 9);
    }
  });

  it("G1-CO2-002 0 mmHg is at 88 % of the band height and each mmHg raises the line by 1.6 % of it: 50 mmHg is at 8 %, 55 mmHg at the top edge", () => {
    for (const height of [107, 57]) {
      const mapping = mappingOf("capnogram", height, 6.4);
      expect(mapping.baselineY).toBeCloseTo(0.88 * height, 9);
      expect(mapping.baselineY - 50 * mapping.gainPxPerUnit).toBeCloseTo(0.08 * height, 9);
      expect(mapping.baselineY - 55 * mapping.gainPxPerUnit).toBeCloseTo(0, 9);
    }
  });

  it("G1-ECG-006 G1-SPO-001 G1-CO2-001 G1-SCR-018 a missing source is a dashed baseline of 13 px dashes in the colour and the width of the trace, at the rest line of the band (OQ-2604)", () => {
    for (const [kind, band, colour] of TRACES) {
      const config = traceConfigOf({
        kind,
        band: regionOf(LANDSCAPE_LAYOUT, band),
        pxPerMm: 6.4,
        colour,
        originMs: 0,
        disconnected: true,
        sample: SAMPLE,
      });
      expect(config.disconnected).toBe(true);
      expect(config.baseline).toEqual({
        dash: { dashPx: 13, gapPx: 13 },
        lineWidth: 2.75,
        colour,
      });
      expect(config.mapping.baselineY).toBe(mappingOf(kind, config.rect.height, 6.4).baselineY);
    }
  });

  it("G1-ECG-009 OQ-2605 the sample rates are those of the waveform engine, the capnogram at least one sample per px of its sweep", () => {
    expect(sampleRateOf("ecg", 6.4)).toBe(ECG_SAMPLE_RATE_HZ);
    expect(sampleRateOf("pleth", 2.3)).toBe(PLETH_SAMPLE_RATE_HZ);
    expect(sampleRateOf("capnogram", 6.4)).toBe(80);
    expect(sampleRateOf("capnogram", 2.3)).toBe(29);
    expect(sampleRateOf("capnogram", 0.5)).toBe(CAPNOGRAM_SAMPLE_RATE_HZ);
  });

  it("G1-ECG-009 the write position is a function of the clock time and the stage only, never of the window: the same time gives the same x on the same stage", () => {
    const config = configIn(LANDSCAPE_LAYOUT, "ecg", "ecg.trace", SCREEN_THEME.ecg);
    expect(writePositionPx(config, 1000)).toBeCloseTo(160, 9);
    expect(writePositionPx(config, 1000)).toBe(writePositionPx(config, 1000));
    const portrait = configIn(PORTRAIT_LAYOUT, "ecg", "ecg.trace", SCREEN_THEME.ecg);
    expect(writePositionPx(portrait, 1000)).toBeCloseTo(57.5, 9);
  });
});
