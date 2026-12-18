import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";
import type { PartialNumericVitals } from "@openresus/protocol";

import { completeVitals, zipVitals } from "./vital-values.js";

import type { VitalSteps } from "./catalogue/preset-definition.js";
import type { VitalRecord, VitalTargets } from "./vital-values.js";
import type { z } from "zod";

/** Lowest and highest value of a vital. */
interface VitalRange {
  readonly min: number;
  readonly max: number;
}

function rangeOf(schema: z.ZodNumber): VitalRange {
  return {
    min: schema.minValue ?? Number.NEGATIVE_INFINITY,
    max: schema.maxValue ?? Number.POSITIVE_INFINITY,
  };
}

/** The range of every numeric vital, taken from the protocol's schemas. */
const VITAL_RANGES: VitalRecord<VitalRange> = {
  hr: rangeOf(NUMERIC_VITAL_SHAPE.hr),
  spo2: rangeOf(NUMERIC_VITAL_SHAPE.spo2),
  systolic: rangeOf(NUMERIC_VITAL_SHAPE.systolic),
  diastolic: rangeOf(NUMERIC_VITAL_SHAPE.diastolic),
  mean: rangeOf(NUMERIC_VITAL_SHAPE.mean),
  etco2: rangeOf(NUMERIC_VITAL_SHAPE.etco2),
  rr: rangeOf(NUMERIC_VITAL_SHAPE.rr),
  temperatureC: rangeOf(NUMERIC_VITAL_SHAPE.temperatureC),
  perfusionIndex: rangeOf(NUMERIC_VITAL_SHAPE.perfusionIndex),
  cohb: rangeOf(NUMERIC_VITAL_SHAPE.cohb),
  methb: rangeOf(NUMERIC_VITAL_SHAPE.methb),
};

/**
 * The values the vitals reach when relative steps are added to the values they
 * are heading to (the `to` of each target). Each result is kept inside the
 * vital's range, so a step never leaves the protocol's bounds.
 *
 * @param targets - The current targets of the vitals.
 * @param steps - Signed amounts per vital; vitals without a step are left out.
 * @returns The new target values of the stepped vitals only.
 */
export function stepVitals(targets: VitalTargets, steps: VitalSteps): PartialNumericVitals {
  return zipVitals(
    zipVitals(targets, completeVitals(steps), (target, amount) =>
      amount === undefined ? undefined : target.to + amount,
    ),
    VITAL_RANGES,
    (value, range) =>
      value === undefined ? undefined : Math.min(range.max, Math.max(range.min, value)),
  );
}
