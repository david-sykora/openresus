import type { HeartVector } from "./heart-vector.js";

/** The deflections of a beat: P, Q, R, S, T and U (a beat may have several pulses of one wave, for example a notched R). */
export type WaveName = "p" | "q" | "r" | "s" | "t" | "u";

/**
 * Where the times of a pulse are measured from, which also fixes their unit.
 *
 * - `pOnset`: the start of the P wave (`pWaveAt` of the beat); times in milliseconds.
 * - `qrsOnset`: the start of the QRS (`at` of the beat); times in QRS durations
 *   (1 is the whole QRS), so the complex stretches with its duration.
 * - `qrsEnd`: the end of the QRS (`at + qrsMs`); times in milliseconds at a beat
 *   interval of one second, stretched with the beat interval like the QT interval.
 */
export type PulseAnchor = "pOnset" | "qrsOnset" | "qrsEnd";

/**
 * One deflection of a beat template: an asymmetric Gaussian pulse of the heart
 * vector. The vector gives the direction and the size at the peak; the lead voltage
 * of the pulse is the dot product of the vector with the lead vector
 * (see `projectOnLead`), so every lead shows the same pulse consistently.
 */
export interface TemplatePulse {
  /** Which deflection the pulse belongs to. */
  readonly wave: WaveName;
  /** What the times are measured from; also the unit of `centre`, `rise` and `fall`. */
  readonly anchor: PulseAnchor;
  /** Position of the peak relative to the anchor (unit by anchor). */
  readonly centre: number;
  /** Standard deviation of the part before the peak (unit by anchor, positive). */
  readonly rise: number;
  /** Standard deviation of the part after the peak (unit by anchor, positive). */
  readonly fall: number;
  /** The heart vector at the peak in millivolts (x left, y inferior, z anterior). */
  readonly vector: HeartVector;
  /** The pulse is only drawn when the beat rate is at or below this rate in beats per minute (a U wave disappears in a fast rhythm). */
  readonly maxRateBpm?: number;
}

/**
 * Morphology of a beat.
 *
 * - `normal`: narrow QRS with P and T wave (sinus, atrial and supraventricular beats).
 * - `junctional`: as `normal` but with a retrograde (inverted) P wave right after the QRS.
 * - `bundle-branch-block`: left bundle-branch block: wide, broad notched R without septal q wave in
 *   the left leads, QS in V1 to V3, discordant ST segment and T wave.
 * - `right-bundle-branch-block`: wide QRS with rsR' in V1, a wide S in I and V6 and T negative in V1 and V2.
 * - `flutter-conducted`: narrow QRS with a small T wave (the flutter waves are separate).
 * - `ventricular`: idioventricular beat: left-bundle-branch-block-like with an inferior axis, an
 *   isoelectric segment and a discordant T wave.
 * - `ventricular-tachycardia`: a 3-D loop of three QRS pulses (right-bundle-branch-block-like, left
 *   superior axis) and a discordant T pulse; in lead II one smooth negative lobe and one positive
 *   lobe without isoelectric segment (monomorphic and polymorphic VT).
 * - `escape`: wide QRS of a ventricular escape beat: the QRS and T pulses of the right bundle-branch block.
 * - `paced`: right ventricular apical pacing: left-bundle-branch-block-like with a left superior
 *   axis and a discordant ST-T.
 */
export type BeatTemplateId =
  | "normal"
  | "junctional"
  | "bundle-branch-block"
  | "right-bundle-branch-block"
  | "flutter-conducted"
  | "ventricular"
  | "ventricular-tachycardia"
  | "escape"
  | "paced";

/** A beat morphology: the pulses of its deflections. */
export interface BeatTemplate {
  /** Which morphology this is. */
  readonly id: BeatTemplateId;
  /** The pulses of the beat. */
  readonly pulses: readonly TemplatePulse[];
}
