import type { TranslationKey } from "@openresus/i18n";
import type { MonitorC3Mode } from "@openresus/protocol";

import { scaleMidOf } from "../monitoring/co2.js";
import { waveformLeadOf } from "../monitoring/ecg-curves.js";
import { calibrationOf } from "../monitoring/ecg-display.js";
import { curveFieldsOf } from "./geometry.js";

import type { ChannelDisplay, EcgCurveDisplay, TraceKind } from "../machine/index.js";
import type { FieldId } from "../menus/field-order.js";
import type { Co2Unit } from "../monitoring/co2.js";
import type { WaveformLead } from "../monitoring/ecg-curves.js";
import type { CalibrationMark, GainFactor } from "../monitoring/ecg-display.js";

/** The colour token of a curve (C3-SCR-076). */
export type CurveToken = "ecg" | "spo2" | "co2";

/** The signal a curve field shows; it gives the speed and the rest line of the sweep. */
export type CurveSignal = "ecg" | "pleth" | "co2";

/** What a curve field prints and how its sweep is set up; plain data, so that equal views give one canvas. */
export interface CurveView {
  readonly field: FieldId;
  readonly labelKey: TranslationKey;
  readonly token: CurveToken;
  readonly signal: CurveSignal;
  /** The ECG calibration mark with its label (C3-SCR-028); `undefined` for the other curves. */
  readonly calibration: CalibrationMark | undefined;
  /** The unit on the second line of the label; only the CO2 curve has one (C3-SCR-027). */
  readonly unitKey: TranslationKey | undefined;
  /** The sweep speed in mm/s (C3-SCR-002). */
  readonly speedMmPerS: number;
  /** What the canvas draws: the trace, the flat line or the no-signal line (C3-ECG-013, C3-SPO-009). */
  readonly trace: TraceKind;
  /** The time at which the write point is at the left edge of the trace area (C3-ECG-015). */
  readonly originMs: number;
  /** The lead of an ECG curve as the waveform engine draws it. */
  readonly lead: WaveformLead | undefined;
  /** The curve shows the pads lead `DE` or `DEauto`: no pacer spike, no small lozenge (C3-PAC-048). */
  readonly padsLead: boolean;
  /** Pulses delivered before this time get no spike in the curve (C3-PAC-048). */
  readonly spikesFrom: number;
  /** The gain of an ECG curve (C3-ECG-010). */
  readonly gain: GainFactor;
  /** The 20 Hz filter smooths the ECG traces (C3-ECG-016). */
  readonly filter20Hz: boolean;
  /** The share of the curve field the pleth peaks fill (C3-SPO-005). */
  readonly peakShare: number;
  /** The upper end of the CO2 scale in mmHg (C3-CO2-005). */
  readonly scaleMaxMmHg: number;
  /** The scale axis of the CO2 curve: the unit and the number at mid-scale (C3-CO2-005). */
  readonly axis: Co2AxisView | undefined;
}

/** What the scale axis of the CO2 curve prints besides the zero label. */
export interface Co2AxisView {
  readonly unit: Co2Unit;
  /** The number at mid-scale in the unit: 30, 40, 50 mmHg or 4.0, 5.3, 6.7 kPa. */
  readonly mid: number;
}

const UNUSED = {
  lead: undefined,
  padsLead: false,
  spikesFrom: 0,
  gain: 1,
  filter20Hz: false,
  peakShare: 0,
  scaleMaxMmHg: 0,
  axis: undefined,
} as const;

function ecgCurve(curve: EcgCurveDisplay, display: ChannelDisplay): CurveView {
  return {
    ...UNUSED,
    field: curve.field,
    labelKey: curve.labelKey,
    token: "ecg",
    signal: "ecg",
    calibration: calibrationOf(curve.gain),
    unitKey: undefined,
    speedMmPerS: display.ecg.speed,
    trace: curve.trace,
    originMs: curve.traceFrom,
    lead: waveformLeadOf(curve.lead),
    padsLead: curve.padsLead,
    spikesFrom: curve.spikesFrom,
    gain: curve.gain,
    filter20Hz: display.ecg.filter20Hz,
  };
}

function co2Curve(field: FieldId, display: ChannelDisplay): CurveView {
  const { co2 } = display;
  return {
    ...UNUSED,
    field,
    labelKey: "device.monitorC3.curve.co2",
    token: "co2",
    signal: "co2",
    calibration: undefined,
    unitKey: co2.unit === "kPa" ? "device.monitorC3.unit.kPa" : "device.monitorC3.unit.mmHg",
    speedMmPerS: co2.speed,
    trace: co2.trace,
    originMs: 0,
    scaleMaxMmHg: co2.scaleMaxMmHg,
    axis: { unit: co2.unit, mid: scaleMidOf(co2.unit, co2.scale) },
  };
}

function plethCurve(field: FieldId, display: ChannelDisplay): CurveView {
  return {
    ...UNUSED,
    field,
    labelKey: "device.monitorC3.curve.pleth",
    token: "spo2",
    signal: "pleth",
    calibration: undefined,
    unitKey: undefined,
    speedMmPerS: display.spo2.speed,
    trace: display.spo2.trace,
    originMs: 0,
    peakShare: display.spo2.peakShare,
  };
}

/**
 * The curve fields of the view of a mode (C3-SCR-025, C3-SCR-075): monitoring `DEauto` or
 * `IIauto`, `III`, `Pleth`, `CO2`; AED and manual mode `DEauto` and `III`; pacer mode `DEauto` and
 * `CO2`. The labels follow the auto lead and the leads chosen in the curve menus (C3-ECG-006).
 *
 * @param mode - The device mode.
 * @param display - What the channels show.
 * @returns The curve fields from top to bottom.
 */
export function curveViewsOf(mode: MonitorC3Mode, display: ChannelDisplay): readonly CurveView[] {
  return curveFieldsOf(mode).flatMap((field): readonly CurveView[] => {
    const ecg = display.ecg.curves.find((curve) => curve.field === field);
    if (ecg !== undefined) {
      return [ecgCurve(ecg, display)];
    }
    return [field === "curve3" ? plethCurve(field, display) : co2Curve(field, display)];
  });
}
