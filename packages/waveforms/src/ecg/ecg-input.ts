import { z } from "zod";

import { EcgPathologySchema, PatientRhythmSchema } from "@openresus/protocol";
import type { EcgPathology, PatientRhythm } from "@openresus/protocol";

import { MAX_WINDOW_MS } from "../schedule/beat-event.js";
import { describeIssues } from "../schedule/describe-issues.js";
import { WaveformError } from "../waveform-error.js";
import { EcgLeadSchema } from "./ecg-lead.js";
import { EcgOverlaysSchema } from "./ecg-overlays.js";
import { EVENT_LOOKAHEAD_MS, EVENT_LOOKBACK_MS } from "./rhythm-render.js";
import { ECG_SAMPLE_RATE_HZ, MS_PER_SECOND } from "./sample-grid.js";

import type { EcgLead } from "./ecg-lead.js";
import type { EcgOverlays } from "./ecg-overlays.js";

/** Most samples one query returns. */
export const MAX_ECG_SAMPLES = 1_000_000;

/** Lowest and highest sample rate a query accepts, in hertz. */
export const MIN_SAMPLE_RATE_HZ = 25;
export const MAX_SAMPLE_RATE_HZ = 2000;

/** The fields of a query that describe the window: shared by {@link sampleEcg} and `sampleEcgLeads`. */
export const WINDOW_FIELDS = {
  rhythm: PatientRhythmSchema,
  t0Ms: z.number(),
  count: z.int().min(0).max(MAX_ECG_SAMPLES),
  sampleRateHz: z.number().min(MIN_SAMPLE_RATE_HZ).max(MAX_SAMPLE_RATE_HZ).optional(),
  overlays: EcgOverlaysSchema.optional(),
  pathology: EcgPathologySchema.optional(),
} as const;

/**
 * Input of {@link sampleEcg}: the rhythm, the lead, the window and the overlays.
 *
 * `previousRhythm` is the rhythm before the last change of `rhythm`; with it
 * the signal changes smoothly over the first beat boundary after
 * `rhythm.startedAtMs`. Leave it out once the change is over.
 */
export const EcgSampleInputSchema = z.strictObject({
  ...WINDOW_FIELDS,
  previousRhythm: PatientRhythmSchema.optional(),
  lead: EcgLeadSchema,
});

/** Input of {@link sampleEcg}. */
export type EcgSampleInput = z.input<typeof EcgSampleInputSchema>;

/** A validated window of the ECG: the rhythm, the samples and the overlays, with the defaults filled in. */
export interface EcgWindow {
  /** The rhythm to draw. */
  readonly rhythm: PatientRhythm;
  /** The rhythm before the last change, while the change is still fading. */
  readonly previousRhythm?: PatientRhythm;
  /** Session time of the first sample in milliseconds. */
  readonly t0Ms: number;
  /** Number of samples. */
  readonly count: number;
  /** Samples per second ({@link ECG_SAMPLE_RATE_HZ} when the input gives none). */
  readonly sampleRateHz: number;
  /** The overlays (none when the input gives none). */
  readonly overlays: EcgOverlays;
  /** The ECG pathology of the patient; absent when the input gives none. */
  readonly pathology?: EcgPathology;
}

/** Validated input of {@link sampleEcg}, with the defaults filled in. */
export interface ParsedEcgInput extends EcgWindow {
  /** The lead. */
  readonly lead: EcgLead;
}

/**
 * Checks the window of a query against the schedule's limits.
 *
 * @param rhythm - The current rhythm.
 * @param previous - The rhythm before the last change, if the query has one.
 * @param count - Number of samples.
 * @param sampleRateHz - Samples per second.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` when the window is longer than the schedule
 *   can serve, or the previous rhythm starts after the current one.
 */
export function checkWindow(
  rhythm: PatientRhythm,
  previous: PatientRhythm | undefined,
  count: number,
  sampleRateHz: number,
): void {
  const durationMs = (count * MS_PER_SECOND) / sampleRateHz;
  if (durationMs > MAX_WINDOW_MS - EVENT_LOOKBACK_MS - EVENT_LOOKAHEAD_MS) {
    throw new WaveformError(
      "INVALID_SAMPLE_INPUT",
      `The window of ${String(durationMs)} ms is too long`,
    );
  }
  if (previous !== undefined && previous.startedAtMs > rhythm.startedAtMs) {
    throw new WaveformError(
      "INVALID_SAMPLE_INPUT",
      "The previous rhythm must not start after the current rhythm",
    );
  }
}

/**
 * The `pathology` field of a validated window: present only when the query has one.
 *
 * @param pathology - The validated pathology of the query, if any.
 * @returns An object to spread into the window.
 */
export function pathologyField(pathology: EcgPathology | undefined): Pick<EcgWindow, "pathology"> {
  return pathology === undefined ? {} : { pathology };
}

/**
 * Validates the input of a sampling query.
 *
 * @param input - The input to check.
 * @returns The input with the default sample rate.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` when a field violates the schema, the
 *   window is longer than the schedule can serve, or the previous rhythm starts after the current one.
 */
export function parseEcgInput(input: unknown): ParsedEcgInput {
  const result = EcgSampleInputSchema.safeParse(input);
  if (!result.success) {
    throw new WaveformError("INVALID_SAMPLE_INPUT", describeIssues(result.error.issues));
  }
  const sampleRateHz = result.data.sampleRateHz ?? ECG_SAMPLE_RATE_HZ;
  const previous = result.data.previousRhythm;
  checkWindow(result.data.rhythm, previous, result.data.count, sampleRateHz);
  return {
    rhythm: result.data.rhythm,
    ...(previous === undefined ? {} : { previousRhythm: previous }),
    lead: result.data.lead,
    t0Ms: result.data.t0Ms,
    count: result.data.count,
    sampleRateHz,
    overlays: result.data.overlays ?? {},
    ...pathologyField(result.data.pathology),
  };
}
