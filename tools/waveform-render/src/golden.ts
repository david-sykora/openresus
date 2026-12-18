import { z } from "zod";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";
import { sampleEcg } from "@openresus/waveforms";

import { STRIP_DURATION_MS, catalogueRhythms } from "./rhythms.js";

/** Folder of the golden files, relative to the repository root. */
export const GOLDEN_DIRECTORY = "packages/waveforms/src/ecg/golden";

/** Samples per second of the golden files. */
export const GOLDEN_SAMPLE_RATE_HZ = 250;

/** Samples of a golden file (the strip length at the golden sample rate). */
export const GOLDEN_SAMPLE_COUNT = (STRIP_DURATION_MS * GOLDEN_SAMPLE_RATE_HZ) / 1000;

/** Decimals of a stored sample: the rounding stays far below the test tolerance of 1e-6. */
const SAMPLE_DECIMALS = 1e7;

/** Schema of a golden file. */
export const GoldenFileSchema = z.strictObject({
  rhythm: PatientRhythmSchema,
  lead: z.literal("II"),
  t0Ms: z.literal(0),
  sampleRateHz: z.literal(GOLDEN_SAMPLE_RATE_HZ),
  samples: z.array(z.number()).length(GOLDEN_SAMPLE_COUNT),
});

/** A golden file: a rhythm and the lead II voltages the generator draws for it. */
export type GoldenFile = z.infer<typeof GoldenFileSchema>;

/**
 * Draws the golden samples of a rhythm: lead II, from session time 0, at the
 * golden sample rate, with no overlays.
 *
 * @param rhythm - The rhythm.
 * @returns The golden file content.
 */
export function createGolden(rhythm: PatientRhythm): GoldenFile {
  const samples = sampleEcg({
    rhythm,
    lead: "II",
    t0Ms: 0,
    count: GOLDEN_SAMPLE_COUNT,
    sampleRateHz: GOLDEN_SAMPLE_RATE_HZ,
  });
  return {
    rhythm,
    lead: "II",
    t0Ms: 0,
    sampleRateHz: GOLDEN_SAMPLE_RATE_HZ,
    samples: Array.from(samples, (value) => Math.round(value * SAMPLE_DECIMALS) / SAMPLE_DECIMALS),
  };
}

/**
 * Path of the golden file of a rhythm, relative to the repository root.
 *
 * @param rhythmId - Catalogue key.
 * @returns The path.
 */
export function goldenPath(rhythmId: string): string {
  return `${GOLDEN_DIRECTORY}/${rhythmId}.json`;
}

/**
 * Plans the golden files: one per catalogue rhythm, as JSON text before formatting.
 *
 * @returns Repository-relative path to the file content.
 */
export function planGoldenFiles(): ReadonlyMap<string, string> {
  return new Map(
    catalogueRhythms().map((rhythm) => [
      goldenPath(rhythm.id),
      JSON.stringify(createGolden(rhythm)),
    ]),
  );
}
