import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";

import type { LeadChoice, LeadId } from "./ecg-leads.js";

/** The cut-off of the 20 Hz filter in Hz (C3-ECG-016). */
export const FILTER_20HZ_CUTOFF_HZ = 20;

/** The fixed gains of the ECG curves (C3-ECG-010); `x1` is 10 mm/mV. */
export type GainFactor = 0.25 | 0.5 | 1 | 2;

/** The gain row: `Auto` or a fixed gain, in the order of the list (C3-ECG-027). */
export type GainChoice = "auto" | GainFactor;

/** The gain row in rotation order. */
export const GAIN_CHOICES: readonly GainChoice[] = ["auto", 0.25, 0.5, 1, 2];

/** The fixed gains from the largest to the smallest, the order in which `Auto` tries them. */
const GAINS_DESCENDING: readonly GainFactor[] = [2, 1, 0.5, 0.25];

/** Sweep speeds of the ECG and the pleth in mm/s (C3-ECG-012, C3-SPO-005). */
export const CURVE_SPEEDS: readonly (12.5 | 25 | 50)[] = [12.5, 25, 50];

/** A sweep speed of the ECG or the pleth. */
export type CurveSpeed = (typeof CURVE_SPEEDS)[number];

const SCREEN_WIDTH_PX = 640;
const SCREEN_WIDTH_MM = 171;
const MM_PER_MV_AT_X1 = 10;

/** Px per mV at gain `x1`: 10 mm/mV at 3.743 px/mm = 37.4 px (C3-ECG-010, C3-SCR-002). */
export const PX_PER_MV_AT_X1 = (MM_PER_MV_AT_X1 * SCREEN_WIDTH_PX) / SCREEN_WIDTH_MM;

/** The height of the calibration mark at gain `x1`: 1 mV is 37 px (C3-SCR-028, C3-ECG-011). */
const CALIBRATION_PX_AT_X1 = 37;

/** `Auto` fills 50 % of the curve field of 94 px with the largest QRS: 47 px (C3-ECG-010, OQ-599). */
export const AUTO_GAIN_FIELD_PX = 47;

/** How long the largest QRS is looked at when `Auto` chooses a gain, in milliseconds (OQ-599). */
export const AUTO_GAIN_WINDOW_MS = 4000;

/**
 * The gain `Auto` picks: the largest fixed gain whose peak-to-peak QRS height stays within 50 % of
 * the curve field (C3-ECG-010, OQ-599).
 *
 * @param peakToPeakMv - The largest peak-to-peak amplitude of the ECG curves in mV.
 * @returns The fixed gain; `x0.25` when even that is too large.
 */
export function autoGainFor(peakToPeakMv: number): GainFactor {
  return (
    GAINS_DESCENDING.find((gain) => peakToPeakMv * PX_PER_MV_AT_X1 * gain <= AUTO_GAIN_FIELD_PX) ??
    0.25
  );
}

/** The calibration mark of a curve (C3-ECG-011, C3-SCR-028). */
export interface CalibrationMark {
  /** The height of the pulse in px, drawn from the baseline up. */
  readonly heightPx: number;
  /** The mark stands for 0.5 mV: the label reads `0.5mV` (at `x2`). */
  readonly halfMillivolt: boolean;
}

/**
 * The calibration mark at a gain: 1 mV is 37 px at `x1`, 18 px at `x0.5` and 9 px at `x0.25`; at
 * `x2` the mark shows 0.5 mV in 37 px and the label `0.5mV` (C3-ECG-011, OQ-583).
 *
 * @param gain - The gain in use.
 * @returns The height and the label variant.
 */
export function calibrationOf(gain: GainFactor): CalibrationMark {
  return gain === 2
    ? { heightPx: CALIBRATION_PX_AT_X1, halfMillivolt: true }
    : { heightPx: Math.floor(CALIBRATION_PX_AT_X1 * gain), halfMillivolt: false };
}

const LEAD_LABEL_KEYS: Readonly<Record<LeadId, TranslationKey>> = {
  DE: "device.monitorC3.curve.de",
  I: "device.monitorC3.curve.i",
  II: "device.monitorC3.curve.ii",
  III: "device.monitorC3.curve.iii",
  aVR: "device.monitorC3.curve.aVR",
  aVL: "device.monitorC3.curve.aVL",
  aVF: "device.monitorC3.curve.aVF",
  "-aVR": "device.monitorC3.curve.negAVR",
  V1: "device.monitorC3.curve.v1",
  V2: "device.monitorC3.curve.v2",
  V3: "device.monitorC3.curve.v3",
  V4: "device.monitorC3.curve.v4",
  V5: "device.monitorC3.curve.v5",
  V6: "device.monitorC3.curve.v6",
};

/**
 * The curve label of a fixed lead: the plain lead name without gain (C3-ECG-006).
 *
 * @param lead - The lead.
 * @returns The catalogue key.
 */
export function leadLabelKey(lead: LeadId): TranslationKey {
  return entryOf(LEAD_LABEL_KEYS, lead);
}

const LEAD_ROW_KEYS: Readonly<Record<LeadChoice, TranslationKey>> = {
  auto: "device.monitorC3.menu.lead.auto",
  DE: "device.monitorC3.menu.lead.de",
  I: "device.monitorC3.menu.lead.i",
  II: "device.monitorC3.menu.lead.ii",
  III: "device.monitorC3.menu.lead.iii",
  aVR: "device.monitorC3.menu.lead.aVR",
  aVL: "device.monitorC3.menu.lead.aVL",
  aVF: "device.monitorC3.menu.lead.aVF",
  "-aVR": "device.monitorC3.menu.lead.negAVR",
  V1: "device.monitorC3.menu.lead.v1",
  V2: "device.monitorC3.menu.lead.v2",
  V3: "device.monitorC3.menu.lead.v3",
  V4: "device.monitorC3.menu.lead.v4",
  V5: "device.monitorC3.menu.lead.v5",
  V6: "device.monitorC3.menu.lead.v6",
};

/**
 * The text of a lead in the lead row of the curve context menu (`Auto II/DE`, `Lead III`,
 * C3-ECG-032).
 *
 * @param choice - The lead choice.
 * @returns The catalogue key.
 */
export function leadRowKey(choice: LeadChoice): TranslationKey {
  return entryOf(LEAD_ROW_KEYS, choice);
}

const GAIN_ROW_KEYS: ReadonlyMap<GainChoice, TranslationKey> = new Map<GainChoice, TranslationKey>([
  ["auto", "device.monitorC3.menu.gain.auto"],
  [0.25, "device.monitorC3.menu.gain.x025"],
  [0.5, "device.monitorC3.menu.gain.x05"],
  [1, "device.monitorC3.menu.gain.x1"],
  [2, "device.monitorC3.menu.gain.x2"],
]);

/**
 * The text of a gain in the gain row (`Auto`, `x0.25`, `x0.5`, `x1`, `x2`, C3-ECG-027).
 *
 * @param choice - The gain choice.
 * @returns The catalogue key.
 */
export function gainRowKey(choice: GainChoice): TranslationKey {
  return GAIN_ROW_KEYS.get(choice) ?? "device.monitorC3.menu.gain.x1";
}

const SPEED_ROW_KEYS: ReadonlyMap<number, TranslationKey> = new Map<number, TranslationKey>([
  [3.13, "device.monitorC3.menu.speed.v3p13"],
  [6.25, "device.monitorC3.menu.speed.v6p25"],
  [12.5, "device.monitorC3.menu.speed.v12p5"],
  [25, "device.monitorC3.menu.speed.v25"],
  [50, "device.monitorC3.menu.speed.v50"],
]);

/**
 * The text of a sweep speed in a sweep row (`25 mm/s`, C3-ECG-027, C3-CO2-007).
 *
 * @param speed - The speed in mm/s.
 * @returns The catalogue key.
 */
export function speedRowKey(speed: number): TranslationKey {
  return SPEED_ROW_KEYS.get(speed) ?? "device.monitorC3.menu.speed.v25";
}
