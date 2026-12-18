import type { PartialNumericVitals, Vitals } from "@openresus/protocol";

import { stepBaseVital } from "./coalesced-vitals.js";
import {
  DIASTOLIC_BOUNDS,
  ETCO2_KPA_BOUNDS,
  ETCO2_MMHG_BOUNDS,
  HR_BOUNDS,
  RR_BOUNDS,
  SPO2_BOUNDS,
  SYSTOLIC_BOUNDS,
  TEMPERATURE_BOUNDS,
  clampToBounds,
  kpaToMmHg,
  mmHgToKpa,
  steppedDiastolic,
  steppedSystolic,
  steppedVital,
} from "./vital-math.js";

import type { Etco2Unit } from "../shell/units-store.js";
import type { VitalTargets } from "./coalesced-vitals.js";
import type { VitalBounds } from "./vital-math.js";

/** Scalar vitals the run screen can step. */
export type ScalarVitalKey = "hr" | "spo2" | "rr" | "temperatureC";

function boundsOf(key: ScalarVitalKey): VitalBounds {
  switch (key) {
    case "hr":
      return HR_BOUNDS;
    case "spo2":
      return SPO2_BOUNDS;
    case "rr":
      return RR_BOUNDS;
    case "temperatureC":
      return TEMPERATURE_BOUNDS;
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

function snapshotOf(vitals: Vitals, key: ScalarVitalKey): number | null {
  switch (key) {
    case "hr":
      return vitals.hr;
    case "spo2":
      return vitals.spo2;
    case "rr":
      return vitals.rr;
    case "temperatureC":
      return vitals.temperatureC;
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

function targetOf(targets: VitalTargets, key: ScalarVitalKey): number | undefined {
  switch (key) {
    case "hr":
      return targets.hr;
    case "spo2":
      return targets.spo2;
    case "rr":
      return targets.rr;
    case "temperatureC":
      return targets.temperatureC;
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/** Builds a `setVitals` patch for one scalar vital. */
export function patchScalar(key: ScalarVitalKey, value: number): PartialNumericVitals {
  switch (key) {
    case "hr":
      return { hr: value };
    case "spo2":
      return { spo2: value };
    case "rr":
      return { rr: value };
    case "temperatureC":
      return { temperatureC: value };
    default: {
      const unexpected: never = key;
      return unexpected;
    }
  }
}

/** Steps one scalar vital and returns the patch, or undefined at a bound (CF-11). */
export function stepScalar(
  vitals: Vitals,
  targets: VitalTargets,
  key: ScalarVitalKey,
  delta: number,
  trendTo?: number,
): PartialNumericVitals | undefined {
  const current = stepBaseVital(snapshotOf(vitals, key), targetOf(targets, key), trendTo);
  if (current === null) {
    return undefined;
  }
  const next = steppedVital(current, delta, boundsOf(key));
  return next === undefined ? undefined : patchScalar(key, next);
}

/**
 * Steps EtCO2 in the browser unit and returns mmHg for the command. A step of 0.1 kPa is smaller
 * than the whole mmHg the session stores, so when it rounds back to the stored value the step moves
 * it by 1 mmHg instead: every step that is not at a limit changes the value (MX-41).
 */
export function stepEtco2(
  vitals: Vitals,
  targets: VitalTargets,
  unit: Etco2Unit,
  delta: number,
  trendTo?: number,
): PartialNumericVitals | undefined {
  const mmHg = stepBaseVital(vitals.etco2, targets.etco2, trendTo);
  if (mmHg === null) {
    return undefined;
  }
  if (unit === "kPa") {
    const next = steppedVital(mmHgToKpa(mmHg), delta, ETCO2_KPA_BOUNDS);
    if (next === undefined) {
      return undefined;
    }
    const stored = kpaToMmHg(next);
    return {
      etco2: stored === mmHg ? clampToBounds(mmHg + Math.sign(delta), ETCO2_MMHG_BOUNDS) : stored,
    };
  }
  const next = steppedVital(mmHg, delta, ETCO2_MMHG_BOUNDS);
  return next === undefined ? undefined : { etco2: next };
}

/** Steps systolic without going below diastolic (CF-11). */
export function stepSys(
  vitals: Vitals,
  targets: VitalTargets,
  delta: number,
  trendSys?: number,
  trendDia?: number,
): PartialNumericVitals | undefined {
  const systolic = stepBaseVital(vitals.systolic, targets.systolic, trendSys);
  const diastolic = stepBaseVital(vitals.diastolic, targets.diastolic, trendDia);
  if (systolic === null || diastolic === null) {
    return undefined;
  }
  const next = steppedSystolic(systolic, diastolic, delta);
  return next === undefined ? undefined : { systolic: next };
}

/** Steps diastolic without going above systolic (CF-11). */
export function stepDia(
  vitals: Vitals,
  targets: VitalTargets,
  delta: number,
  trendSys?: number,
  trendDia?: number,
): PartialNumericVitals | undefined {
  const systolic = stepBaseVital(vitals.systolic, targets.systolic, trendSys);
  const diastolic = stepBaseVital(vitals.diastolic, targets.diastolic, trendDia);
  if (systolic === null || diastolic === null) {
    return undefined;
  }
  const next = steppedDiastolic(diastolic, systolic, delta);
  return next === undefined ? undefined : { diastolic: next };
}

export {
  DIASTOLIC_BOUNDS,
  ETCO2_KPA_BOUNDS,
  ETCO2_MMHG_BOUNDS,
  HR_BOUNDS,
  RR_BOUNDS,
  SPO2_BOUNDS,
  SYSTOLIC_BOUNDS,
  TEMPERATURE_BOUNDS,
  boundsOf,
};
