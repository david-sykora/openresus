import { disconnectedDash } from "@openresus/device-sdk/sweep";
import type { SweepConfig, SweepMarkerSource, SweepSampler } from "@openresus/device-sdk/sweep";
import {
  CAPNOGRAM_SAMPLE_RATE_HZ,
  ECG_SAMPLE_RATE_HZ,
  PLETH_SAMPLE_RATE_HZ,
} from "@openresus/waveforms";

import { heightOf } from "./layout.js";
import {
  CO2_ZERO_FROM_BOTTOM,
  ERASE_GAP_PX,
  PX_PER_MM,
  TRACE_BAND_LEFT,
  TRACE_BAND_WIDTH,
  TRACE_LINE_PX,
} from "./wave-layout.js";

import type { Box } from "./layout.js";
import type { WaveKind } from "./mode-layout.js";

/**
 * The sweep of one waveform row (D3-SCR-004, D3-SCR-012, D3-SCR-117, D3-SCR-118): a canvas as wide
 * as the trace band and as high as the row, at the speed of its setting, with the write position a
 * function of the clock time only. A row without a sampler writes its no-signal look (D3-SCR-036).
 */

/** What a sweep is built from. */
export interface SweepSpec {
  /** The row: its box x 0..533 and the y range. */
  readonly box: Box;
  readonly kind: Exclude<WaveKind, "empty">;
  /** The sweep speed of the row's setting, in mm/s. */
  readonly speedMmPerS: number;
  /** The session time at which the write position is at the left edge of the band (D3-SCR-118). */
  readonly originMs: number;
  /** The trace colour: the `ecg`, `spo2` or `co2` token of the palette in force. */
  readonly colour: string;
  /** The markers of the row (D3-SCR-037): only the marker layers `PaceMarkers` and `RwaveMarkers` set them. */
  readonly markers?: SweepMarkerSource;
  /** The sampler of the row: the ECG sampler (mV, `ecg-sampler.ts`), the pleth or capnogram sampler (px, `signal-sampler.ts`); the flat line without one. */
  readonly sample?: SweepSampler;
  /** The px per mV of an ECG row at its gain (D3-ECG-021); the sampler gives mV. The pleth and capnogram samplers give px. */
  readonly pxPerMv?: number;
}

/** A line at the baseline: what a pleth row or a CO2 row writes without a valid signal (D3-SCR-036). */
const FLAT_LINE: SweepSampler = (_t0Ms, count) => Array.from({ length: count }, () => 0);

/**
 * The baseline of an ECG or pleth row: its vertical centre, as an offset from the row top (D3-SCR-033).
 *
 * @param height - The height of the row in px.
 * @returns The offset of the baseline row from the row top.
 */
export function baselineOffsetOf(height: number): number {
  return Math.floor((height - 1) / 2);
}

/**
 * The line that a row writes at rest, as an offset from its top: the vertical centre for ECG and
 * pleth, the zero line (row bottom - 10) for CO2 (D3-SCR-033, OQ-2408).
 *
 * @param kind - What the row shows.
 * @param height - The height of the row in px.
 * @returns The offset from the row top.
 */
export function restLineOffsetOf(kind: Exclude<WaveKind, "empty">, height: number): number {
  return kind === "co2" ? height - 1 - CO2_ZERO_FROM_BOTTOM : baselineOffsetOf(height);
}

/**
 * The sample rate the sweep of a row asks its sampler for, in Hz: the rate of the waveform engine
 * for the ECG and the pleth; the capnogram is drawn from at least one sample per px of sweep, and at
 * least the rate of the engine, so a fast sweep does not draw it in coarse steps.
 *
 * @param kind - What the row shows.
 * @param speedMmPerS - The sweep speed of the row in mm/s.
 * @returns The rate in Hz.
 */
export function sampleRateOf(kind: Exclude<WaveKind, "empty">, speedMmPerS: number): number {
  switch (kind) {
    case "ecg1":
    case "ecg2":
      return ECG_SAMPLE_RATE_HZ;
    case "pleth":
      return PLETH_SAMPLE_RATE_HZ;
    case "co2":
      return Math.max(CAPNOGRAM_SAMPLE_RATE_HZ, Math.ceil(speedMmPerS * PX_PER_MM));
  }
}

/**
 * The sweep configuration of a row. The canvas covers x 12..524 and the row's y range. An ECG row
 * is never `disconnected`: its trace and its dashed line (13 px dash, 13 px gap, 2 px, at its
 * baseline) come from its history, the dashed line from the write position on (D3-ECG-027,
 * `EcgSweepCanvas`); a pleth row and a CO2 row write the flat line where they have no signal
 * (D3-SCR-036, OQ-2414, `signal-sampler.ts`).
 *
 * @param spec - The row, speed, origin and colour.
 * @returns The configuration for the sweep canvas; a new object restarts the sweep.
 */
export function sweepConfigOf(spec: SweepSpec): SweepConfig {
  const height = heightOf(spec.box);
  return {
    rect: { x: TRACE_BAND_LEFT, y: spec.box.top, width: TRACE_BAND_WIDTH, height },
    pxPerMm: PX_PER_MM,
    speedMmPerS: spec.speedMmPerS,
    sampleRateHz: sampleRateOf(spec.kind, spec.speedMmPerS),
    sample: spec.sample ?? FLAT_LINE,
    mapping: {
      gainPxPerUnit: spec.pxPerMv ?? 1,
      baselineY: restLineOffsetOf(spec.kind, height),
      minY: 0,
      maxY: height - 1,
    },
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour: spec.colour,
    originMs: spec.originMs,
    disconnected: false,
    baseline: { dash: disconnectedDash, lineWidth: TRACE_LINE_PX, colour: spec.colour },
    ...(spec.markers === undefined ? {} : { markers: spec.markers }),
  };
}
