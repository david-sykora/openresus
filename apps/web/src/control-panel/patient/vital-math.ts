import { MAX_TEMPERATURE_C, MIN_TEMPERATURE_C } from "@openresus/protocol";

/** Heart rate bounds. */
export const HR_BOUNDS = { min: 0, max: 300, step: 5 } as const;

/** SpO2 bounds. */
export const SPO2_BOUNDS = { min: 0, max: 100, step: 1 } as const;

/** Systolic pressure bounds. */
export const SYSTOLIC_BOUNDS = { min: 0, max: 250, step: 5 } as const;

/** Diastolic pressure bounds. */
export const DIASTOLIC_BOUNDS = { min: 0, max: 150, step: 5 } as const;

/** EtCO2 bounds in mmHg. */
export const ETCO2_MMHG_BOUNDS = { min: 0, max: 100, step: 1 } as const;

/** EtCO2 bounds in kPa. */
export const ETCO2_KPA_BOUNDS = { min: 0, max: 13.3, step: 0.1 } as const;

/** Respiratory rate bounds. */
export const RR_BOUNDS = { min: 0, max: 60, step: 1 } as const;

/** Temperature bounds (protocol). */
export const TEMPERATURE_BOUNDS = {
  min: MIN_TEMPERATURE_C,
  max: MAX_TEMPERATURE_C,
  step: 0.1,
} as const;

/** mmHg to kPa factor. */
const MMHG_TO_KPA = 0.1333;

/** One step of a coalesced vital edit. */
export interface VitalBounds {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/**
 * Converts EtCO2 from mmHg to kPa, rounded to 0.1.
 *
 * @param mmHg - Value in mmHg.
 * @returns Value in kPa with one decimal place.
 */
export function mmHgToKpa(mmHg: number): number {
  return Math.round(mmHg * MMHG_TO_KPA * 10) / 10;
}

/**
 * Converts EtCO2 from kPa to mmHg for `setVitals` (server stores mmHg).
 *
 * @param kPa - Value in kPa.
 * @returns Whole mmHg.
 */
export function kpaToMmHg(kPa: number): number {
  return Math.round(kPa / MMHG_TO_KPA);
}

/**
 * Clamps a value to bounds and rounds to the step grid.
 *
 * @param value - Proposed value.
 * @param bounds - Min, max and step.
 */
export function clampToBounds(value: number, bounds: VitalBounds): number {
  const stepped = Math.round(value / bounds.step) * bounds.step;
  const rounded = roundToStep(stepped, bounds.step);
  if (rounded < bounds.min) {
    return bounds.min;
  }
  if (rounded > bounds.max) {
    return bounds.max;
  }
  return rounded;
}

/**
 * Next value after a +/- press. Returns `undefined` when the button is at the bound.
 *
 * @param current - Current value.
 * @param delta - Signed step count (usually -1 or +1).
 * @param bounds - Min, max and step.
 */
export function steppedVital(
  current: number,
  delta: number,
  bounds: VitalBounds,
): number | undefined {
  const next = clampToBounds(current + delta * bounds.step, bounds);
  if (next === current) {
    return undefined;
  }
  return next;
}

/**
 * Systolic after a step, never below the current diastolic.
 *
 * @param systolic - Current systolic.
 * @param diastolic - Current diastolic.
 * @param delta - Signed step count.
 */
export function steppedSystolic(
  systolic: number,
  diastolic: number,
  delta: number,
): number | undefined {
  const next = steppedVital(systolic, delta, SYSTOLIC_BOUNDS);
  if (next === undefined || next < diastolic) {
    return undefined;
  }
  return next;
}

/**
 * Diastolic after a step, never above the current systolic.
 *
 * @param diastolic - Current diastolic.
 * @param systolic - Current systolic.
 * @param delta - Signed step count.
 */
export function steppedDiastolic(
  diastolic: number,
  systolic: number,
  delta: number,
): number | undefined {
  const next = steppedVital(diastolic, delta, DIASTOLIC_BOUNDS);
  if (next === undefined || next > systolic) {
    return undefined;
  }
  return next;
}

/**
 * Whether a typed systolic/diastolic pair is valid.
 *
 * @param systolic - Typed systolic.
 * @param diastolic - Typed diastolic.
 */
export function bloodPressureValid(systolic: number, diastolic: number): boolean {
  return (
    systolic >= SYSTOLIC_BOUNDS.min &&
    systolic <= SYSTOLIC_BOUNDS.max &&
    diastolic >= DIASTOLIC_BOUNDS.min &&
    diastolic <= DIASTOLIC_BOUNDS.max &&
    diastolic <= systolic
  );
}

/**
 * Whether a typed single vital is inside its bounds.
 *
 * @param value - Typed value.
 * @param bounds - Bounds of the vital.
 */
export function vitalEntryValid(value: number, bounds: VitalBounds): boolean {
  return Number.isFinite(value) && value >= bounds.min && value <= bounds.max;
}

function roundToStep(value: number, step: number): number {
  const decimals = step < 1 ? 1 : 0;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}
