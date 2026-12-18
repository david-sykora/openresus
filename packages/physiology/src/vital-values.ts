import type { PartialNumericVitals } from "@openresus/protocol";

import { evaluateVital } from "./vital-target.js";

import type { VitalTarget } from "./vital-target.js";

/** The numeric vitals the patient model moves with targets. */
export const NUMERIC_VITAL_KEYS = [
  "hr",
  "spo2",
  "systolic",
  "diastolic",
  "mean",
  "etco2",
  "rr",
  "temperatureC",
  "perfusionIndex",
  "cohb",
  "methb",
] as const;

/** Name of a numeric vital. */
export type NumericVitalKey = (typeof NUMERIC_VITAL_KEYS)[number];

/** One entry of type `TValue` for every numeric vital. */
export type VitalRecord<TValue> = Readonly<Record<NumericVitalKey, TValue>>;

/** The target of every numeric vital. */
export type VitalTargets = VitalRecord<VitalTarget>;

/** A number for every numeric vital. */
export type VitalValues = VitalRecord<number>;

/**
 * Builds a record from another one, entry by entry.
 *
 * @param record - The source record.
 * @param project - Gives the new entry from the old entry and the vital's name.
 * @returns The new record.
 */
export function mapVitals<TValue, TResult>(
  record: VitalRecord<TValue>,
  project: (value: TValue, key: NumericVitalKey) => TResult,
): VitalRecord<TResult> {
  return {
    hr: project(record.hr, "hr"),
    spo2: project(record.spo2, "spo2"),
    systolic: project(record.systolic, "systolic"),
    diastolic: project(record.diastolic, "diastolic"),
    mean: project(record.mean, "mean"),
    etco2: project(record.etco2, "etco2"),
    rr: project(record.rr, "rr"),
    temperatureC: project(record.temperatureC, "temperatureC"),
    perfusionIndex: project(record.perfusionIndex, "perfusionIndex"),
    cohb: project(record.cohb, "cohb"),
    methb: project(record.methb, "methb"),
  };
}

/**
 * Builds a record from two others, entry by entry.
 *
 * @param first - The first source record.
 * @param second - The second source record.
 * @param combine - Gives the new entry from both old entries.
 * @returns The new record.
 */
export function zipVitals<TFirst, TSecond, TResult>(
  first: VitalRecord<TFirst>,
  second: VitalRecord<TSecond>,
  combine: (firstValue: TFirst, secondValue: TSecond) => TResult,
): VitalRecord<TResult> {
  return {
    hr: combine(first.hr, second.hr),
    spo2: combine(first.spo2, second.spo2),
    systolic: combine(first.systolic, second.systolic),
    diastolic: combine(first.diastolic, second.diastolic),
    mean: combine(first.mean, second.mean),
    etco2: combine(first.etco2, second.etco2),
    rr: combine(first.rr, second.rr),
    temperatureC: combine(first.temperatureC, second.temperatureC),
    perfusionIndex: combine(first.perfusionIndex, second.perfusionIndex),
    cohb: combine(first.cohb, second.cohb),
    methb: combine(first.methb, second.methb),
  };
}

/**
 * Spreads a partial set of vitals over all vitals; the missing ones are `undefined`.
 *
 * @param partial - Any subset of the numeric vitals.
 * @returns A record with an entry for every vital.
 */
export function completeVitals(partial: PartialNumericVitals): VitalRecord<number | undefined> {
  return {
    hr: partial.hr,
    spo2: partial.spo2,
    systolic: partial.systolic,
    diastolic: partial.diastolic,
    mean: partial.mean,
    etco2: partial.etco2,
    rr: partial.rr,
    temperatureC: partial.temperatureC,
    perfusionIndex: partial.perfusionIndex,
    cohb: partial.cohb,
    methb: partial.methb,
  };
}

/**
 * Adds the mean pressure to a set of vitals that gives systolic and diastolic
 * pressure but no mean: `round((systolic + 2 * diastolic) / 3)` mmHg. An
 * explicit mean wins, and nothing is derived when only one of systolic and
 * diastolic is given.
 *
 * @param changes - Any subset of the numeric vitals.
 * @returns `changes` itself, or a copy with the derived `mean`.
 */
export function deriveMean(changes: PartialNumericVitals): PartialNumericVitals {
  const { systolic, diastolic, mean } = changes;
  if (mean !== undefined || systolic === undefined || diastolic === undefined) {
    return changes;
  }
  return { ...changes, mean: meanPressure(systolic, diastolic) };
}

/**
 * The mean arterial pressure of a systolic and a diastolic pressure:
 * `round((systolic + 2 * diastolic) / 3)` mmHg.
 *
 * @param systolic - Systolic pressure in mmHg.
 * @param diastolic - Diastolic pressure in mmHg.
 * @returns The mean pressure in mmHg, rounded to an integer.
 */
export function meanPressure(systolic: number, diastolic: number): number {
  return Math.round((systolic + 2 * diastolic) / MEAN_PRESSURE_DIVISOR);
}

/**
 * The vitals without the heart rate (US-01: a preset applied "vitals only" leaves the heart rate
 * and the rhythm rate alone).
 *
 * @param vitals - Any subset of the numeric vitals.
 * @returns A copy without `hr`.
 */
export function withoutHeartRate(vitals: PartialNumericVitals): PartialNumericVitals {
  const copy: PartialNumericVitals = { ...vitals };
  delete copy.hr;
  return copy;
}

/**
 * Evaluates every vital target at a session time (not rounded).
 *
 * @param targets - The targets.
 * @param atMs - Session time in milliseconds.
 * @returns The interpolated values.
 */
export function evaluateVitalTargets(targets: VitalTargets, atMs: number): VitalValues {
  return mapVitals(targets, (target) => evaluateVital(target, atMs));
}

/** Mean arterial pressure is one third of the systolic pressure plus two thirds of the diastolic pressure. */
const MEAN_PRESSURE_DIVISOR = 3;

const TEMPERATURE_DECIMALS = 1;
const PERFUSION_INDEX_DECIMALS = 2;
const METHB_DECIMALS = 1;

function decimalsOf(key: NumericVitalKey): number {
  if (key === "temperatureC") {
    return TEMPERATURE_DECIMALS;
  }
  if (key === "perfusionIndex") {
    return PERFUSION_INDEX_DECIMALS;
  }
  return key === "methb" ? METHB_DECIMALS : 0;
}

/**
 * Rounds a vital for a snapshot: temperature to 0.1 degrees Celsius, perfusion
 * index to 0.01 percent, MetHb to 0.1 percent and every other vital to an
 * integer (halves round up).
 *
 * @param key - Which vital the value belongs to.
 * @param value - The unrounded value.
 * @returns The rounded value.
 */
export function roundVital(key: NumericVitalKey, value: number): number {
  const factor = 10 ** decimalsOf(key);
  return Math.round(value * factor) / factor;
}

/**
 * Rounds every vital for a snapshot (see {@link roundVital}).
 *
 * @param values - The unrounded values.
 * @returns The rounded values.
 */
export function roundVitals(values: VitalValues): VitalValues {
  return mapVitals(values, (value, key) => roundVital(key, value));
}
