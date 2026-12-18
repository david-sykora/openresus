import { z } from "zod";

import { NUMERIC_VITAL_SHAPE, SessionTimeMsSchema } from "@openresus/protocol";

import { CprOverlaySchema } from "../ecg/ecg-overlays.js";
import {
  MAX_CHANNEL_RATE_HZ,
  MAX_CHANNEL_SAMPLES,
  MIN_CHANNEL_RATE_HZ,
  parseChannelInput,
} from "../pulse/pulse-input.js";

import type { CprOverlay } from "../ecg/ecg-overlays.js";

/** Sample rate of the capnogram in hertz. */
export const CAPNOGRAM_SAMPLE_RATE_HZ = 20;

/**
 * Input of {@link sampleCapnogram}: the seed and start of the breath schedule,
 * the respiratory rate and the end-tidal CO2 of the snapshot, the window and
 * the compression overlay of the ECG.
 *
 * `rr` is in breaths per minute and `etco2` in mmHg (the vitals of the same
 * names); `null` and 0 give no breaths. The seed should stay the same while
 * the patient breathes on (a new rhythm seed moves the breaths).
 */
export const CapnogramSampleInputSchema = z.strictObject({
  seed: z.uint32(),
  startedAtMs: SessionTimeMsSchema,
  rr: NUMERIC_VITAL_SHAPE.rr.nullable(),
  etco2: NUMERIC_VITAL_SHAPE.etco2.nullable(),
  t0Ms: z.number(),
  count: z.int().min(0).max(MAX_CHANNEL_SAMPLES),
  sampleRateHz: z.number().min(MIN_CHANNEL_RATE_HZ).max(MAX_CHANNEL_RATE_HZ).optional(),
  cpr: CprOverlaySchema.optional(),
});

/** Input of {@link sampleCapnogram}. */
export type CapnogramSampleInput = z.input<typeof CapnogramSampleInputSchema>;

/** Validated input of {@link sampleCapnogram}, with the defaults filled in. */
export interface ParsedCapnogramInput {
  readonly seed: number;
  readonly startedAtMs: number;
  readonly rr: number | null;
  readonly etco2: number | null;
  readonly t0Ms: number;
  readonly count: number;
  readonly sampleRateHz: number;
  readonly cpr?: CprOverlay;
}

/**
 * Validates the input of a capnogram query.
 *
 * @param input - The input to check.
 * @returns The input with the default sample rate.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` for invalid input.
 */
export function parseCapnogramInput(input: unknown): ParsedCapnogramInput {
  const parsed = parseChannelInput(CapnogramSampleInputSchema, input);
  return {
    seed: parsed.seed,
    startedAtMs: parsed.startedAtMs,
    rr: parsed.rr,
    etco2: parsed.etco2,
    t0Ms: parsed.t0Ms,
    count: parsed.count,
    sampleRateHz: parsed.sampleRateHz ?? CAPNOGRAM_SAMPLE_RATE_HZ,
    ...(parsed.cpr === undefined ? {} : { cpr: parsed.cpr }),
  };
}
