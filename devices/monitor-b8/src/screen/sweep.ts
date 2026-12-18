import type { SweepConfig, SweepSampler } from "@openresus/device-sdk/sweep";
import {
  CAPNOGRAM_SAMPLE_RATE_HZ,
  ECG_SAMPLE_RATE_HZ,
  PLETH_SAMPLE_RATE_HZ,
} from "@openresus/waveforms";

import type { FieldView } from "./waveform-fields.js";

/** The panel pixel is 0.294 mm square: `pxPerMm` = 1 / 0.294 = 3.401 (B8-SCR-002). */
export const PX_PER_MM = 1 / 0.294;

/** The erase gap ahead of the write point, in px (B8-SCR-031, OQ-1050). */
export const ERASE_GAP_PX = 21;

/** The trace stroke, 2 px (B8-SCR-031, OQ-1050). */
export const TRACE_LINE_PX = 2;

/** The capnogram is drawn from at least one sample per px of sweep, and at least the rate of the engine. */
export function capnogramRateHz(speedMmPerS: number): number {
  return Math.max(CAPNOGRAM_SAMPLE_RATE_HZ, Math.ceil(speedMmPerS * PX_PER_MM));
}

/**
 * The sample rate the sweep of a field asks its source for: the rate of the waveform engine for the
 * ECG and the pleth, one sample per px for the capnogram.
 *
 * @param field - The field.
 * @returns The rate in Hz.
 */
export function sampleRateOf(field: Pick<FieldView, "id" | "speedMmPerS">): number {
  switch (field.id) {
    case "ecg1":
    case "ecg2":
      return ECG_SAMPLE_RATE_HZ;
    case "pleth":
      return PLETH_SAMPLE_RATE_HZ;
    case "co2":
      return capnogramRateHz(field.speedMmPerS);
  }
}

/** A trace with no valid signal: a straight line, written by the sweep like a trace (04, "Flat line", OQ-1144). */
const flatLine: SweepSampler = (_t0Ms, count) => Array.from({ length: count }, () => 0);

/**
 * The sweep of one field: a canvas over the field, in the parameter colour, writing the flat line
 * at the baseline of the field from the left edge of the area at `originMs` (B8-SCR-004,
 * B8-SCR-031, B8-SCR-032). A new origin or a new width makes a new configuration, which the canvas
 * draws from the start (B8-SCR-033).
 *
 * @param field - The field.
 * @param colour - The CSS colour of the trace.
 * @param originMs - The clock time at which the write point is at the left edge of the area.
 * @param sample - Where the samples come from; the flat line when omitted.
 * @returns The configuration for the sweep canvas.
 */
export function sweepConfigOf(
  field: FieldView,
  colour: string,
  originMs: number,
  sample: SweepSampler = flatLine,
): SweepConfig {
  const { box } = field;
  return {
    rect: { x: box.left, y: box.top, width: box.width, height: box.height },
    pxPerMm: PX_PER_MM,
    speedMmPerS: field.speedMmPerS,
    sampleRateHz: sampleRateOf(field),
    sample,
    mapping: { gainPxPerUnit: 1, baselineY: field.baselineY, minY: 0, maxY: box.height - 1 },
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour,
    originMs,
    disconnected: false,
    baseline: { dash: { dashPx: 2, gapPx: 2 }, lineWidth: TRACE_LINE_PX, colour },
  };
}
