import type { SweepConfig, SweepSampler } from "@openresus/device-sdk/sweep";

import { entryOf } from "../lookup.js";
import { PX_PER_MV_AT_X1 } from "../monitoring/ecg-display.js";
import {
  capnogramDrawRateHz,
  ECG_RATE_HZ,
  NO_PACING,
  NO_SHOCKS,
  PLETH_RATE_HZ,
  createCapnogramSampler,
  createEcgSampler,
  createPlethSampler,
} from "./curve-samplers.js";
import { CURVE_ANATOMY } from "./CurveField.js";
import { PX_PER_MM } from "./geometry.js";
import { SCREEN_THEME } from "./theme.js";

import type { PacingSource, PatientSource, ShockSource } from "./curve-samplers.js";
import type { CurveView } from "./curve-view.js";
import type { PixelRect } from "./geometry.js";
import type { PaletteName } from "./theme.js";

/** The erase gap ahead of the write point, in px (C3-SCR-030, OQ-514). */
export const ERASE_GAP_PX = 20;

/** The trace and baseline stroke, 1 logical px (C3-SCR-097, OQ-514). */
export const TRACE_LINE_PX = 1;

/** The dashed baseline: 2 px dots and 2 px gaps, drawn once without a moving gap (C3-SCR-033, OQ-533). */
export const BASELINE_DASH = { dashPx: 2, gapPx: 2 } as const;

/**
 * Where the zero line of the CO2 scale lies in curve field 4, as an offset from the top of the
 * field: the scale of 60 mmHg at about 1.47 px per mmHg fills 88 px of the 94 px field, so the zero
 * line stands 4 px above its bottom edge (OQ-532).
 */
export const CO2_ZERO_LINE_Y = 90;

/** The height of the full CO2 scale in px: 88 px for 60 mmHg is 1.47 px per mmHg (C3-CO2-005). */
export const CO2_SCALE_SPAN_PX = 88;

/** The foot of the pleth pulses stands on the same line as the CO2 zero line (OQ-677). */
export const PLETH_FOOT_Y = 90;

/** The sample rate the sweep asks its source for, by signal. */
function sampleRateOf(view: CurveView): number {
  switch (view.signal) {
    case "ecg":
      return ECG_RATE_HZ;
    case "pleth":
      return PLETH_RATE_HZ;
    case "co2":
      return capnogramDrawRateHz(view.speedMmPerS);
  }
}

function samplerOf(
  view: CurveView,
  patient: PatientSource,
  pacing: PacingSource,
  shocks: ShockSource,
): SweepSampler {
  switch (view.signal) {
    case "ecg":
      return createEcgSampler(patient, view, pacing, shocks);
    case "pleth":
      return createPlethSampler(patient, view, pacing);
    case "co2":
      return createCapnogramSampler(patient, view);
  }
}

/** The rest line of a sweep and the scale of its values, as offsets from the top of the field (C3-SCR-033). */
function mappingOf(view: CurveView, height: number): SweepConfig["mapping"] {
  switch (view.signal) {
    case "ecg":
      return {
        gainPxPerUnit: PX_PER_MV_AT_X1 * view.gain,
        baselineY: CURVE_ANATOMY.baselineY,
        minY: 0,
        maxY: height - 1,
      };
    case "pleth":
      return {
        gainPxPerUnit: view.peakShare * height,
        baselineY: view.trace === "noSignal" ? CURVE_ANATOMY.baselineY : PLETH_FOOT_Y,
        minY: 0,
        maxY: height - 1,
      };
    case "co2":
      return {
        gainPxPerUnit: CO2_SCALE_SPAN_PX / Math.max(view.scaleMaxMmHg, 1),
        baselineY: CO2_ZERO_LINE_Y,
        minY: CO2_ZERO_LINE_Y - CO2_SCALE_SPAN_PX,
        maxY: CO2_ZERO_LINE_Y,
      };
  }
}

/**
 * The sweep of one curve field: a canvas over the trace area x 31..638 of the field, in the curve
 * colour, showing the trace of the signal, its flat line, or the dashed baseline of a curve without
 * a signal (C3-SCR-030, C3-SCR-033, C3-SCR-097). The trace starts at the left edge at `originMs`.
 *
 * @param view - The curve field.
 * @param rect - The curve field in screen px.
 * @param palette - The palette in force.
 * @param patient - Where the samplers read the patient from.
 * @param pacing - Where the samplers read the pacing overlay of the pacer from.
 * @param shocks - Where the ECG samplers read the times of the shocks the device delivered from.
 * @returns The configuration for the sweep canvas.
 */
export function sweepConfigOf(
  view: CurveView,
  rect: PixelRect,
  palette: PaletteName,
  patient: PatientSource,
  pacing: PacingSource = NO_PACING,
  shocks: ShockSource = NO_SHOCKS,
): SweepConfig {
  const colour = entryOf(entryOf(SCREEN_THEME, palette), view.token);
  return {
    rect: {
      x: CURVE_ANATOMY.traceLeft,
      y: rect.y,
      width: CURVE_ANATOMY.traceRight + 1 - CURVE_ANATOMY.traceLeft,
      height: rect.height,
    },
    pxPerMm: PX_PER_MM,
    speedMmPerS: view.speedMmPerS,
    sampleRateHz: sampleRateOf(view),
    sample: samplerOf(view, patient, pacing, shocks),
    mapping: mappingOf(view, rect.height),
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour,
    originMs: view.originMs,
    disconnected: view.trace === "noSignal",
    baseline: { dash: BASELINE_DASH, lineWidth: TRACE_LINE_PX, colour },
  };
}
