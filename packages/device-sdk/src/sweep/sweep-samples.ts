import { SweepError } from "./sweep-error.js";
import { sampleIndexAtOrAfter, sampleTimeMs } from "./sweep-math.js";

import type { SweepConfig } from "./sweep-types.js";

/**
 * Asks the sample function for `count` consecutive samples from grid index
 * `startIndex` and checks the answer.
 *
 * @throws SweepError `INVALID_SAMPLES` when the count is wrong or a value is not finite.
 */
export function fetchSamples(
  config: SweepConfig,
  startIndex: number,
  count: number,
): readonly number[] {
  const values = config.sample(sampleTimeMs(startIndex, config.sampleRateHz), count);
  if (values.length !== count || !values.every((value) => Number.isFinite(value))) {
    throw new SweepError(
      "INVALID_SAMPLES",
      `The sample function must return ${String(count)} finite values from index ${String(startIndex)}`,
    );
  }
  return values;
}

/** Grid index of the first sample that is drawn (the first one not before `originMs`). */
export function firstIndexOf(config: SweepConfig): number {
  return sampleIndexAtOrAfter(config.originMs, config.sampleRateHz);
}
