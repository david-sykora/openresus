import { z } from "zod";

import { PresetIdSchema, RhythmIdSchema } from "./catalogue-ids.js";
import { MAX_RATE_BPM } from "./patient-rhythm.js";

/** Longest isoelectric pause after a shock, in milliseconds (10 s). */
export const MAX_ISOELECTRIC_PAUSE_MS = 10_000;

/** The outcome stays as it is: the shock changes nothing. */
export const UnchangedShockOutcomeSchema = z.strictObject({
  kind: z.literal("unchanged"),
});

/** The outcome is a preset, applied at once. */
export const PresetShockOutcomeSchema = z.strictObject({
  kind: z.literal("preset"),
  /** Key of the preset; the server checks it against the catalogue. */
  presetId: PresetIdSchema,
});

/** The outcome is a rhythm, set with the vitals kept. */
export const RhythmShockOutcomeSchema = z.strictObject({
  kind: z.literal("rhythm"),
  /** Key of the rhythm; the server checks it against the catalogue. */
  rhythmId: RhythmIdSchema,
  /** Rhythm rate in beats per minute (bpm). When absent, the vitals are kept and the rate is the current heart rate held inside the range of the rhythm (as `setRhythm` with `keepVitals`). */
  rateBpm: z.number().min(0).max(MAX_RATE_BPM).optional(),
});

/**
 * What the patient does after a shock, discriminated by `kind`: nothing, a preset or a
 * rhythm. Nothing in it is random; the instructor chooses it.
 */
export const ShockOutcomeSchema = z.discriminatedUnion("kind", [
  UnchangedShockOutcomeSchema,
  PresetShockOutcomeSchema,
  RhythmShockOutcomeSchema,
]);

/** Fields of the `setNextShockOutcome` command. */
export const SetNextShockOutcomePayloadSchema = z.strictObject({
  /** The outcome the next accepted shock applies once; `null` disarms. */
  outcome: ShockOutcomeSchema.nullable(),
});

/** Fields of the `shockOutcomeApplied` entry of the event log. */
export const ShockOutcomeAppliedPayloadSchema = z.strictObject({
  /** `seq` of the `defibrillate` entry of the shock that consumed the outcome. */
  shockSeq: z.int().positive(),
  /** The outcome that was applied. */
  outcome: ShockOutcomeSchema,
  /** How the outcome was chosen: armed in advance by the instructor. */
  via: z.literal("preset"),
  /**
   * Length of the isoelectric pause the shock caused, in milliseconds, 0 to 10 000. Absent
   * means 0: the outcome applied at once.
   */
  isoelectricPauseMs: z.int().min(0).max(MAX_ISOELECTRIC_PAUSE_MS).optional(),
});

/**
 * Payload of `shock:state` (SO-04, server to instructors): the outcome the next shock applies;
 * `null` when nothing is armed (an armed `unchanged` counts as nothing).
 */
export const ShockStateSchema = z.strictObject({
  nextOutcome: ShockOutcomeSchema.nullable(),
});

/** What the patient does after a shock. */
export type ShockOutcome = z.infer<typeof ShockOutcomeSchema>;

/** The state of the armed shock outcome that instructors see. */
export type ShockState = z.infer<typeof ShockStateSchema>;
