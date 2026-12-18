/**
 * Origin of a beat, which selects its morphology template.
 *
 * - `sinus`: sinus node, including P waves whose QRS is dropped.
 * - `atrial`: atrial origin without a sinus P wave (atrial fibrillation, flutter, SVT).
 * - `junctional`: AV junction.
 * - `ventricular`: ventricular focus (VT, polymorphic VT, idioventricular rhythm).
 * - `escape`: ventricular escape beat of a complete AV block.
 * - `paced`: paced complex.
 */
export type BeatKind = "sinus" | "atrial" | "junctional" | "ventricular" | "escape" | "paced";

/**
 * One event of a beat schedule, in session time.
 *
 * Normally an event is a QRS complex and `at` is its onset. A P wave that is
 * not followed by a QRS (a dropped beat of an AV block, an independent atrial
 * wave of a complete AV block) is an event too: `conducted` is `false`,
 * `qrsMs` is 0, `pWaveAt` equals `at`.
 */
export interface BeatEvent {
  /** Session time in whole milliseconds: QRS onset, or the P wave for an event without a QRS. */
  readonly at: number;
  /** Origin of the beat. */
  readonly kind: BeatKind;
  /** QRS duration in milliseconds; 0 for an event without a QRS. */
  readonly qrsMs: number;
  /** Whether the QRS was conducted from a preceding atrial impulse (false for dropped, junctional, ventricular, escape and paced beats). */
  readonly conducted: boolean;
  /**
   * Index of the event in its stream, counted from 0 at the start of the rhythm.
   * It is a property of the beat, not of the window it was asked in, so the same
   * beat has the same index in every window. A rhythm with two streams (a
   * third-degree block: P waves and escape beats) counts each stream on its own.
   * For a cycle pattern (Mobitz I and II) the index counts P waves, so the
   * position in the cycle is `beatIndex % pWavesPerCycle`.
   */
  readonly beatIndex: number;
  /** Session time in whole milliseconds of the onset of the P wave of this beat; absent when the beat has none. */
  readonly pWaveAt?: number;
}

/** The beats of one rhythm as a pure function of session time. */
export interface BeatSchedule {
  /**
   * The events with `t0 <= at < t1`, sorted by `at`. The result depends only
   * on the rhythm and the window, never on earlier calls, so a window equals
   * the concatenation of its parts. Events before the start of the rhythm are
   * never returned.
   *
   * @param t0 - Start of the window in milliseconds (inclusive).
   * @param t1 - End of the window in milliseconds (exclusive), not before `t0`.
   * @throws {WaveformError} `INVALID_WINDOW` when a bound is not finite, `t1 < t0`
   *   or the window is longer than {@link MAX_WINDOW_MS}.
   */
  beatsBetween(t0: number, t1: number): readonly BeatEvent[];
}

/** Longest window `beatsBetween` accepts, in milliseconds (one hour). */
export const MAX_WINDOW_MS = 3_600_000;

/** Shortest distance between two QRS complexes, in milliseconds (physiological refractory minimum). */
export const MIN_BEAT_INTERVAL_MS = 200;
