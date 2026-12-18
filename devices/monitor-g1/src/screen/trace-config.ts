import { disconnectedDash } from "@openresus/device-sdk/sweep";
import type { SweepConfig, SweepSampler, SweepValueMapping } from "@openresus/device-sdk/sweep";
import {
  CAPNOGRAM_SAMPLE_RATE_HZ,
  ECG_SAMPLE_RATE_HZ,
  PLETH_SAMPLE_RATE_HZ,
} from "@openresus/waveforms";

import type { Rect } from "./layout-model.js";

/** The three traces of the screen. */
export type TraceKind = "ecg" | "pleth" | "capnogram";

/** The thickness of a trace and of the dashed baseline in px (G1-SCR-018, G1-ECG-005). */
export const TRACE_LINE_PX = 2.75;

/**
 * The width of the erase bar ahead of the write point in px. The specification does not give it; it is
 * wider than twice the line and than the half width of the 16 px sync marker, which the
 * sweep requires (OQ-2605).
 */
export const ERASE_GAP_PX = 12;

/** The ECG sweep speed in mm/s (G1-ECG-005); the pleth runs at the same speed (G1-SPO-002). */
export const ECG_SPEED_MM_PER_S = 25;

/** The capnogram sweep speed in mm/s, half the speed of the other two (G1-CO2-002, G1-STG-006). */
export const CAPNOGRAM_SPEED_MM_PER_S = 12.5;

/** The ECG gain in mm per mV (G1-ECG-005). */
export const ECG_MM_PER_MV = 10;

/** The height of the ECG baseline as a share of the band height, from the top (G1-ECG-005, G1-ECG-006). */
export const ECG_BASELINE_SHARE = 0.6;

/** The height of the pleth baseline (the foot of a pulse) as a share of the band height, from the top (G1-SPO-002). */
export const PLETH_BASELINE_SHARE = 0.82;

/** The height of the peak of a pleth pulse as a share of the band height, from the top (G1-SPO-002). */
export const PLETH_PEAK_SHARE = 0.16;

/** The height of 0 mmHg as a share of the band height, from the top (G1-CO2-002). */
export const CAPNOGRAM_ZERO_SHARE = 0.88;

/** The rise of the capnogram line per mmHg as a share of the band height (G1-CO2-002). */
export const CAPNOGRAM_SHARE_PER_MMHG = 0.016;

/** What the sweep configuration of one trace is built from. */
export interface TraceSpec {
  readonly kind: TraceKind;
  /** The trace band in stage px; the canvas covers it. */
  readonly band: Rect;
  /** Stage px per millimetre of the stage in force (G1-STG-005). */
  readonly pxPerMm: number;
  /** The colour token of the row (G1-SCR-018). */
  readonly colour: string;
  /** The session time at which the write point is at the left edge of the band: the start of the sweep. */
  readonly originMs: number;
  /** The source is not available: a dashed baseline instead of the wave (G1-ECG-006, G1-SPO-001, G1-CO2-001). */
  readonly disconnected: boolean;
  /** The samples of the wave, in the unit of `mappingOf`. */
  readonly sample: SweepSampler;
}

/**
 * The sweep speed of a trace in mm/s (G1-ECG-005, G1-SPO-002, G1-CO2-002).
 *
 * @param kind - The trace.
 * @returns The speed.
 */
export function speedOf(kind: TraceKind): number {
  return kind === "capnogram" ? CAPNOGRAM_SPEED_MM_PER_S : ECG_SPEED_MM_PER_S;
}

/**
 * The sample rate the sweep asks its sampler for: the rate of the waveform engine for the ECG and the
 * pleth; the capnogram is asked at least one sample per px of sweep, so that it is not drawn in
 * coarse steps (as the other monitors draw theirs).
 *
 * @param kind - The trace.
 * @param pxPerMm - Stage px per millimetre.
 * @returns The rate in Hz.
 */
export function sampleRateOf(kind: TraceKind, pxPerMm: number): number {
  switch (kind) {
    case "ecg":
      return ECG_SAMPLE_RATE_HZ;
    case "pleth":
      return PLETH_SAMPLE_RATE_HZ;
    case "capnogram":
      return Math.max(CAPNOGRAM_SAMPLE_RATE_HZ, Math.ceil(speedOf(kind) * pxPerMm));
  }
}

/**
 * The vertical scale of a trace in a band of the given height: the sample unit (mV, a pulse of 1,
 * mmHg) to a position from the top of the band, limited to the band (G1-ECG-005, G1-SPO-002,
 * G1-CO2-002). The rest line of the mapping is also the line of the dashed baseline.
 *
 * @param kind - The trace.
 * @param height - The height of the band in px.
 * @param pxPerMm - Stage px per millimetre.
 * @returns The mapping of the sweep.
 */
export function mappingOf(kind: TraceKind, height: number, pxPerMm: number): SweepValueMapping {
  const limits = { minY: 0, maxY: height };
  switch (kind) {
    case "ecg":
      return {
        gainPxPerUnit: ECG_MM_PER_MV * pxPerMm,
        baselineY: ECG_BASELINE_SHARE * height,
        ...limits,
      };
    case "pleth":
      return {
        gainPxPerUnit: (PLETH_BASELINE_SHARE - PLETH_PEAK_SHARE) * height,
        baselineY: PLETH_BASELINE_SHARE * height,
        ...limits,
      };
    case "capnogram":
      return {
        gainPxPerUnit: CAPNOGRAM_SHARE_PER_MMHG * height,
        baselineY: CAPNOGRAM_ZERO_SHARE * height,
        ...limits,
      };
  }
}

/**
 * The sweep configuration of a trace. The canvas covers the band from its own origin (the band is the
 * positioned parent). A new object restarts the sweep, so the caller makes one only when the stage,
 * the origin or the availability of the source changes.
 *
 * @param spec - The trace, its band, the stage constant and its state.
 * @returns The configuration for `SweepCanvas`.
 */
export function traceConfigOf(spec: TraceSpec): SweepConfig {
  return {
    rect: { x: 0, y: 0, width: spec.band.width, height: spec.band.height },
    pxPerMm: spec.pxPerMm,
    speedMmPerS: speedOf(spec.kind),
    sampleRateHz: sampleRateOf(spec.kind, spec.pxPerMm),
    sample: spec.sample,
    mapping: mappingOf(spec.kind, spec.band.height, spec.pxPerMm),
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour: spec.colour,
    originMs: spec.originMs,
    disconnected: spec.disconnected,
    baseline: { dash: disconnectedDash, lineWidth: TRACE_LINE_PX, colour: spec.colour },
  };
}
