/**
 * The cuff pressure as a function of the clock (B8-NBP-006, B8-NBP-020 to B8-NBP-025): the device
 * keeps no stored pressure, only the ramp that the pressure follows, so a redraw at any time reads
 * the right value and the timeline of a measurement is exact on the injected clock.
 */

/** A movement of the pressure: from a pressure at a rate, starting at a time, until the end pressure (a rate of 0 holds). */
export interface CuffRamp {
  readonly fromMmHg: number;
  readonly toMmHg: number;
  /** mmHg per second, 0 for a hold. */
  readonly ratePerS: number;
  readonly startMs: number;
}

const MS_PER_S = 1000;

/**
 * A ramp that holds a pressure.
 *
 * @param mmHg - The pressure.
 * @param startMs - The clock time the hold starts.
 * @returns The ramp.
 */
export function holdAt(mmHg: number, startMs: number): CuffRamp {
  return { fromMmHg: mmHg, toMmHg: mmHg, ratePerS: 0, startMs };
}

/**
 * A ramp from one pressure to another at a rate.
 *
 * @param fromMmHg - The pressure at the start.
 * @param toMmHg - The end pressure.
 * @param ratePerS - mmHg per second, above 0.
 * @param startMs - The clock time the movement starts.
 * @returns The ramp.
 */
export function rampTo(
  fromMmHg: number,
  toMmHg: number,
  ratePerS: number,
  startMs: number,
): CuffRamp {
  return { fromMmHg, toMmHg, ratePerS, startMs };
}

/**
 * How long a ramp takes: whole milliseconds, 0 for a hold or a ramp of no distance.
 *
 * @param ramp - The ramp.
 * @returns The duration in ms.
 */
export function rampDurationMs(ramp: CuffRamp): number {
  return ramp.ratePerS <= 0
    ? 0
    : Math.round((Math.abs(ramp.toMmHg - ramp.fromMmHg) * MS_PER_S) / ramp.ratePerS);
}

/**
 * The pressure of a ramp at a time: linear from the start pressure to the end pressure, held
 * before the start and after the end.
 *
 * @param ramp - The ramp.
 * @param nowMs - The clock time.
 * @returns The pressure in mmHg, not rounded.
 */
export function pressureAt(ramp: CuffRamp, nowMs: number): number {
  const moved = (ramp.ratePerS * Math.max(0, nowMs - ramp.startMs)) / MS_PER_S;
  return ramp.fromMmHg <= ramp.toMmHg
    ? Math.min(ramp.fromMmHg + moved, ramp.toMmHg)
    : Math.max(ramp.fromMmHg - moved, ramp.toMmHg);
}
