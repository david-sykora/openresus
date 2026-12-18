import { T_WINDOW_START_MS, jPointMs } from "../measure/beat-measures.test-support.js";
import { relativeSamples } from "../measure/lead-signal.test-support.js";
import { MAIN_T_CENTRE_MS } from "../template-data-narrow.js";

import type { BeatTiming, LeadSignal } from "../measure/lead-signal.test-support.js";

/**
 * Three readings of the T wave that the preset tests need beyond the measures of `measure/`:
 * the number of turns of the signal between J + 80 ms and the T end,
 * which tells a two-phase T from a single hump, the lowest value from the T-peak time of the normal
 * template (J + 198 ms at one second) to the T end, which tells a terminal dip from none, and how
 * far the signal rises again after its first maximum, which tells a second lobe from none.
 */

/** Millimetres per millivolt. */
const MM = 10;

/** The hysteresis of the turn count in millimetres: a reversal smaller than this is noise, not a turn. */
const TURN_HYSTERESIS_MM = 0.3;

/** Which way the signal runs in the turn count: not yet decided, rising or falling. */
type Direction = "undecided" | "rising" | "falling";

/** The state of the turn count: the direction, the highest and lowest value of the current run, and the turns so far. */
interface TurnState {
  readonly direction: Direction;
  readonly high: number;
  readonly low: number;
  readonly turns: number;
}

function nextTurnState(state: TurnState, value: number, hysteresis: number): TurnState {
  const high = Math.max(state.high, value);
  const low = Math.min(state.low, value);
  switch (state.direction) {
    case "undecided":
      if (value - low >= hysteresis) {
        return { ...state, direction: "rising", high: value, low };
      }
      return high - value >= hysteresis
        ? { ...state, direction: "falling", high, low: value }
        : { ...state, high, low };
    case "rising":
      return state.high - value >= hysteresis
        ? { direction: "falling", high: state.high, low: value, turns: state.turns + 1 }
        : { ...state, high };
    case "falling":
      return value - state.low >= hysteresis
        ? { direction: "rising", high: value, low: state.low, turns: state.turns + 1 }
        : { ...state, low };
  }
}

/**
 * The number of turns of a series: how often it reverses its direction by at least the hysteresis
 * (a hump is one turn at its peak, a two-phase wave is two). Reversals smaller than the hysteresis
 * are ignored.
 *
 * @param values - The series.
 * @param hysteresis - The smallest reversal that counts, in the unit of the series.
 * @returns The number of turns.
 */
export function turnsOf(values: readonly number[], hysteresis: number): number {
  const first = values.at(0) ?? 0;
  return values.reduce<TurnState>((state, value) => nextTurnState(state, value, hysteresis), {
    direction: "undecided",
    high: first,
    low: first,
    turns: 0,
  }).turns;
}

/**
 * The number of turns of the signal from J + 80 ms to the T end, with a hysteresis of 0.3 mm.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param tEndMs - Session time of the T end in milliseconds.
 * @returns The number of turns: 0 or 1 for a single hump, 2 or more for a two-phase T wave.
 */
export function tTurnsOf(signal: LeadSignal, beat: BeatTiming, tEndMs: number): number {
  const { values } = relativeSamples(signal, beat, jPointMs(beat) + T_WINDOW_START_MS, tEndMs);
  return turnsOf(values, TURN_HYSTERESIS_MM / MM);
}

/**
 * The lowest value of the signal minus the baseline from the T-peak time of the normal template to
 * the T end, in millimetres.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param tEndMs - Session time of the T end in milliseconds.
 * @returns The lowest value in millimetres (negative, zero or positive).
 */
export function tTailMinMmOf(signal: LeadSignal, beat: BeatTiming, tEndMs: number): number {
  const { values } = relativeSamples(signal, beat, jPointMs(beat) + MAIN_T_CENTRE_MS, tEndMs);
  return Math.min(...values) * MM;
}

/** The smallest fall that makes a maximum a first maximum, in millimetres: a smaller ripple is noise. */
const FIRST_MAXIMUM_HYSTERESIS_MM = 0.05;

/** The index of the highest value of a series (the first one when several are equal). */
function indexOfHighest(values: readonly number[]): number {
  return values.reduce((best, value, index) => (value > (values.at(best) ?? 0) ? index : best), 0);
}

/**
 * The index of the first maximum of a series: the highest value before the first fall of at least the
 * hysteresis that follows a rise. A series that starts by falling has no maximum at its start; a
 * series that never falls after a rise has its highest value as the maximum.
 *
 * @param values - The series.
 * @param hysteresis - The smallest fall that counts, in the unit of the series.
 * @returns The index.
 */
function firstMaximumIndex(values: readonly number[], hysteresis: number): number {
  let rising = false;
  let high = values.at(0) ?? 0;
  let highIndex = 0;
  let low = high;
  for (const [index, value] of values.entries()) {
    if (rising && value > high) {
      high = value;
      highIndex = index;
    } else if (rising && high - value >= hysteresis) {
      return highIndex;
    } else if (!rising && value - low >= hysteresis) {
      rising = true;
      high = value;
      highIndex = index;
    } else if (!rising) {
      low = Math.min(low, value);
    }
  }
  return indexOfHighest(values);
}

/**
 * How far the signal rises again after the first maximum of the T window: the largest rise of a
 * later sample above the lowest value between the maximum and that sample, in millimetres. The first
 * maximum is the first peak with a fall of at least 0.05 mm, so a second lobe that is higher than the
 * first still counts. A T wave with one lobe has none (0); a second lobe after a dip gives the height
 * of its rise.
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param tEndMs - Session time of the T end in milliseconds.
 * @returns The rise in millimetres (at least 0).
 */
export function tReRiseMmOf(signal: LeadSignal, beat: BeatTiming, tEndMs: number): number {
  const { values } = relativeSamples(signal, beat, jPointMs(beat) + T_WINDOW_START_MS, tEndMs);
  const after = values.slice(firstMaximumIndex(values, FIRST_MAXIMUM_HYSTERESIS_MM / MM));
  const state = after.reduce(
    (found, value) => ({
      lowest: Math.min(found.lowest, value),
      rise: Math.max(found.rise, value - Math.min(found.lowest, value)),
    }),
    { lowest: after.at(0) ?? 0, rise: 0 },
  );
  return state.rise * MM;
}
