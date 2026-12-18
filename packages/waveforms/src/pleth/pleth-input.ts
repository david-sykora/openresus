import { z } from "zod";

import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";

import {
  PULSE_INPUT_SHAPE,
  checkChannelWindow,
  parseChannelInput,
  pulseSourceOf,
} from "../pulse/pulse-input.js";

import type { CprOverlay } from "../ecg/ecg-overlays.js";
import type { PulseSource } from "../pulse/pulse-input.js";

/** Sample rate of the pleth in hertz. */
export const PLETH_SAMPLE_RATE_HZ = 100;

/**
 * Input of {@link samplePleth}: the rhythm that decides which beats make a
 * pulse (and the previous rhythm during a rhythm change), the perfusion index
 * of the snapshot, the window and the overlays.
 *
 * `perfusionIndex` is the pulse height in percent (the vital of the same
 * name); `null` and 0 give a flat trace. `cpr` is the compression overlay of
 * the ECG, and `pacing` its pacing overlay with the patient's mechanical capture.
 */
export const PlethSampleInputSchema = z.strictObject({
  ...PULSE_INPUT_SHAPE,
  perfusionIndex: NUMERIC_VITAL_SHAPE.perfusionIndex.nullable(),
});

/** Input of {@link samplePleth}. */
export type PlethSampleInput = z.input<typeof PlethSampleInputSchema>;

/** Validated input of {@link samplePleth}, with the defaults filled in. */
export interface ParsedPlethInput extends PulseSource {
  readonly t0Ms: number;
  readonly count: number;
  readonly sampleRateHz: number;
  readonly perfusionIndex: number | null;
  readonly cpr?: CprOverlay;
}

/**
 * Validates the input of a pleth query.
 *
 * @param input - The input to check.
 * @returns The input with the default sample rate.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` for invalid input or a window that is too long.
 */
export function parsePlethInput(input: unknown): ParsedPlethInput {
  const parsed = parseChannelInput(PlethSampleInputSchema, input);
  const sampleRateHz = parsed.sampleRateHz ?? PLETH_SAMPLE_RATE_HZ;
  checkChannelWindow({ ...pulseSourceOf(parsed), count: parsed.count, sampleRateHz });
  return {
    ...pulseSourceOf(parsed),
    t0Ms: parsed.t0Ms,
    count: parsed.count,
    sampleRateHz,
    perfusionIndex: parsed.perfusionIndex,
    ...(parsed.cpr === undefined ? {} : { cpr: parsed.cpr }),
  };
}
