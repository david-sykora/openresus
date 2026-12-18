import { PACER_RANGES, PACER_START_VALUES } from "../fixed-settings.js";

import type { PacerMode } from "./pacer-model.js";

/** The intensity after the first detent up from 0 mA, then the intensity steps by 5 mA (C3-PAC-020). */
export const INTENSITY_FIRST_STEP_MA = 10;

/** The step of the intensity above the first one (C3-PAC-020). */
export const INTENSITY_STEP_MA = 5;

/** The frequency of OVERDRIVE is the displayed HR minus 10 /min, rounded down to a multiple of 5 (C3-PAC-033). */
const OVERDRIVE_OFFSET_PER_MIN = 10;
const OVERDRIVE_ROUNDING_PER_MIN = 5;

/**
 * The intensity after one detent of the jog dial (C3-PAC-020): `0` to `10`, then 5 mA steps up to
 * 150 mA; counter-clockwise the same way down to `0`; at the ends a further detent changes
 * nothing.
 *
 * @param current - The intensity in mA.
 * @param delta - The detent: `1` clockwise, `-1` counter-clockwise.
 * @returns The new intensity in mA.
 */
export function steppedIntensity(current: number, delta: 1 | -1): number {
  const { minMa, maxMa } = PACER_RANGES.intensity;
  if (delta === 1) {
    if (current >= maxMa) {
      return current;
    }
    return current === minMa ? INTENSITY_FIRST_STEP_MA : current + INTENSITY_STEP_MA;
  }
  if (current <= minMa) {
    return current;
  }
  return current <= INTENSITY_FIRST_STEP_MA ? minMa : current - INTENSITY_STEP_MA;
}

/**
 * The frequency after one detent (C3-PAC-026): 30 to 150 /min in steps of 5 in FIX and DEMAND,
 * 30 to 300 /min in steps of 1 in OVERDRIVE; at the limits a further detent changes nothing.
 *
 * @param current - The frequency in /min.
 * @param delta - The detent: `1` clockwise, `-1` counter-clockwise.
 * @param mode - The mode, which decides the range and the step.
 * @returns The new frequency in /min.
 */
export function steppedFrequency(current: number, delta: 1 | -1, mode: PacerMode): number {
  const range = mode === "overdrive" ? PACER_RANGES.overdriveFrequency : PACER_RANGES.frequency;
  return Math.min(range.maxPerMin, Math.max(range.minPerMin, current + delta * range.stepPerMin));
}

/**
 * The frequency when OVERDRIVE is selected: the displayed HR minus 10 /min, rounded down to the
 * next multiple of 5 and limited to 30 to 300 /min (C3-PAC-033, PA20): HR 159 gives 145, HR 179
 * gives 165.
 *
 * @param hr - The displayed HR in beats per minute.
 * @returns The frequency in /min.
 */
export function overdriveFrequency(hr: number): number {
  const rounded =
    Math.floor((hr - OVERDRIVE_OFFSET_PER_MIN) / OVERDRIVE_ROUNDING_PER_MIN) *
    OVERDRIVE_ROUNDING_PER_MIN;
  const { minPerMin, maxPerMin } = PACER_RANGES.overdriveFrequency;
  return Math.min(maxPerMin, Math.max(minPerMin, rounded));
}

/**
 * The frequency when OVERDRIVE ends: a value above 150 or not a multiple of 5 becomes the next
 * lower allowed value, a multiple of 5 and at most 150 (C3-PAC-084, OQ-724).
 *
 * @param frequency - The frequency in /min.
 * @returns The frequency in /min within the range of FIX and DEMAND.
 */
export function frequencyAfterOverdrive(frequency: number): number {
  const { minPerMin, maxPerMin, stepPerMin } = PACER_RANGES.frequency;
  return Math.max(minPerMin, Math.min(maxPerMin, Math.floor(frequency / stepPerMin) * stepPerMin));
}

/** The values a reset (`Off`, a confirmed defibrillation switch, the automatic switch-off) returns to (C3-PAC-002, C3-PAC-053). */
export const RESET_VALUES = PACER_START_VALUES;
