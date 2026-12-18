import { z } from "zod";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { CprOverlaySchema, PacingOverlaySchema } from "../ecg/ecg-overlays.js";
import { MS_PER_SECOND } from "../ecg/sample-grid.js";
import { MAX_WINDOW_MS } from "../schedule/beat-event.js";
import { describeIssues } from "../schedule/describe-issues.js";
import { WaveformError } from "../waveform-error.js";
import { PULSE_REACH_BACK_MS, PULSE_REACH_FORWARD_MS } from "./pulse-beats.js";

/** Most samples one query of the pleth or capnogram channel returns. */
export const MAX_CHANNEL_SAMPLES = 1_000_000;

/** Slowest and fastest sample rate a channel query accepts, in hertz. */
export const MIN_CHANNEL_RATE_HZ = 5;
export const MAX_CHANNEL_RATE_HZ = 1000;

/** Longest delay of a pulse after its QRS onset the window check allows for, in milliseconds. */
const MAX_PULSE_DELAY_MS = 1000;

/**
 * Pacing as the pleth channel sees it: the overlay of the ECG
 * (the pulses the device delivered, the current and the capture threshold),
 * whether the patient's heart contracts after an electrical capture
 * (`mechanicalCapture` of the patient's pacing response) and whether the
 * patient has a pulse at all (`pulsePresent` of the snapshot's flags, PM-04).
 * The paced complexes give pulses only when the snapshot says there is one: a
 * pulse flag that is `false` silences them, an absent flag does not.
 */
export const PulsePacingSchema = PacingOverlaySchema.extend({
  mechanicalCapture: z.boolean(),
  pulsePresent: z.boolean().optional(),
});

/** Pacing as the pleth channel sees it. */
export type PulsePacing = z.infer<typeof PulsePacingSchema>;

/** The fields every pulse channel (the pleth) takes besides its own values. */
export const PULSE_INPUT_SHAPE = {
  rhythm: PatientRhythmSchema,
  previousRhythm: PatientRhythmSchema.optional(),
  t0Ms: z.number(),
  count: z.int().min(0).max(MAX_CHANNEL_SAMPLES),
  sampleRateHz: z.number().min(MIN_CHANNEL_RATE_HZ).max(MAX_CHANNEL_RATE_HZ).optional(),
  cpr: CprOverlaySchema.optional(),
  pacing: PulsePacingSchema.optional(),
} as const;

/** What decides which beats make a pulse. */
export interface PulseSource {
  /** The rhythm. */
  readonly rhythm: PatientRhythm;
  /** The rhythm before the last change, while the change is still fading. */
  readonly previousRhythm?: PatientRhythm | undefined;
  /** Pacing of the device. */
  readonly pacing?: PulsePacing | undefined;
}

/** Fields of a validated query that {@link checkChannelWindow} looks at. */
export interface ChannelWindow {
  readonly rhythm: PatientRhythm;
  readonly previousRhythm?: PatientRhythm | undefined;
  readonly count: number;
  readonly sampleRateHz: number;
}

/**
 * Validates the input of a channel query with its schema.
 *
 * @param schema - The schema of the channel.
 * @param input - The input to check.
 * @returns The validated input.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` when a field violates the schema.
 */
export function parseChannelInput<TSchema extends z.ZodType>(
  schema: TSchema,
  input: unknown,
): z.output<TSchema> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new WaveformError("INVALID_SAMPLE_INPUT", describeIssues(result.error.issues));
  }
  return result.data;
}

/**
 * The part of a validated query that decides which beats make a pulse.
 *
 * @param parsed - The validated query.
 * @returns Rhythm, previous rhythm and pacing.
 */
export function pulseSourceOf(parsed: PulseSource): PulseSource {
  return {
    rhythm: parsed.rhythm,
    ...(parsed.previousRhythm === undefined ? {} : { previousRhythm: parsed.previousRhythm }),
    ...(parsed.pacing === undefined ? {} : { pacing: parsed.pacing }),
  };
}

/**
 * Checks a validated query for what the schema cannot say: the window must be
 * short enough for the beat schedule once the reach of the pulses is added and
 * a previous rhythm must not start after the current one.
 *
 * @param window - The query.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` when the window is too long or the rhythms are in the wrong order.
 */
export function checkChannelWindow(window: ChannelWindow): void {
  const durationMs = (window.count * MS_PER_SECOND) / window.sampleRateHz;
  const reachMs = PULSE_REACH_BACK_MS + PULSE_REACH_FORWARD_MS + MAX_PULSE_DELAY_MS;
  if (durationMs > MAX_WINDOW_MS - reachMs) {
    throw new WaveformError(
      "INVALID_SAMPLE_INPUT",
      `The window of ${String(durationMs)} ms is too long`,
    );
  }
  const previous = window.previousRhythm;
  if (previous !== undefined && previous.startedAtMs > window.rhythm.startedAtMs) {
    throw new WaveformError(
      "INVALID_SAMPLE_INPUT",
      "The previous rhythm must not start after the current rhythm",
    );
  }
}
