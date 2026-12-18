import { z } from "zod";

import { EcgPathologySchema, PatientRhythmSchema } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyValue, PatientRhythm } from "@openresus/protocol";
import { ECG_LEADS, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead, EcgLeadSamples } from "@openresus/waveforms";

import { rhythmById } from "./rhythms.js";
import { pathologyName, pathologyOfValue } from "./twelve-lead-page.js";

/** Folder of the 12-lead golden files, relative to the repository root. */
export const GOLDEN_12_DIRECTORY = "packages/waveforms/src/ecg/golden-12";

/** Samples per second of the 12-lead golden files. */
export const GOLDEN_12_SAMPLE_RATE_HZ = 250;

/** Samples of one lead of a 12-lead golden file: 2.5 s at the golden sample rate. */
export const GOLDEN_12_SAMPLE_COUNT = 625;

/** The rhythms that have a 12-lead golden file; the files with a pathology are {@link GOLDEN_12_PATHOLOGY_FILES}. */
export const GOLDEN_12_RHYTHM_IDS: readonly string[] = [
  "sinus",
  "junctional",
  "bundle-branch-block",
  "right-bundle-branch-block",
  "vt-pulse",
  "idioventricular",
  "av-block-3",
  "paced",
  "vf",
  "atrial-fibrillation",
  "atrial-flutter",
];

/** A 12-lead golden file of a rhythm with an ECG pathology. */
export interface Golden12PathologyFile {
  /** The catalogue rhythm. */
  readonly rhythmId: string;
  /** The preset, the ST value and the stage; in force from time 0. */
  readonly value: EcgPathologyValue;
}

/**
 * The 12-lead golden files with a pathology at the default ST value of the preset:
 * the acute proximal LAD infarction and the lateral NSTE-ACS on sinus rhythm. They are named like
 * the review pages, `<rhythm>-<preset>[-<st>][-<stage>].json`.
 */
export const GOLDEN_12_PATHOLOGY_FILES: readonly Golden12PathologyFile[] = [
  { rhythmId: "sinus", value: { preset: "stemiProximalLad", stMm: 4.5, stage: "acute" } },
  { rhythmId: "sinus", value: { preset: "nsteLateral", stMm: 1.5, stage: null } },
];

/** Decimals of a stored sample: values are rounded to 1e-4 mV. */
const SAMPLE_DECIMALS = 1e4;

const LeadSamplesSchema = z.array(z.number()).length(GOLDEN_12_SAMPLE_COUNT);

/**
 * Schema of a 12-lead golden file: the rhythm, the ECG pathology if the file has one (absent
 * in a file of a rhythm without a pathology) and the samples of the twelve leads (in the order
 * I, II, III, aVR, aVL, aVF, V1 to V6) from session time 0 at 250 Hz.
 */
export const Golden12FileSchema = z.strictObject({
  rhythm: PatientRhythmSchema,
  pathology: EcgPathologySchema.optional(),
  t0Ms: z.literal(0),
  sampleRateHz: z.literal(GOLDEN_12_SAMPLE_RATE_HZ),
  leads: z.strictObject({
    I: LeadSamplesSchema,
    II: LeadSamplesSchema,
    III: LeadSamplesSchema,
    aVR: LeadSamplesSchema,
    aVL: LeadSamplesSchema,
    aVF: LeadSamplesSchema,
    V1: LeadSamplesSchema,
    V2: LeadSamplesSchema,
    V3: LeadSamplesSchema,
    V4: LeadSamplesSchema,
    V5: LeadSamplesSchema,
    V6: LeadSamplesSchema,
  }),
});

/** A 12-lead golden file. */
export type Golden12File = z.infer<typeof Golden12FileSchema>;

function rounded(result: EcgLeadSamples, lead: EcgLead): number[] {
  const samples = result.samples.at(result.leads.indexOf(lead)) ?? new Float32Array(0);
  return Array.from(samples, (value) => Math.round(value * SAMPLE_DECIMALS) / SAMPLE_DECIMALS);
}

/**
 * Draws the 12-lead golden samples of a rhythm: all twelve leads from session time 0 at the
 * golden sample rate, with no overlays, rounded to 1e-4 mV.
 *
 * @param rhythm - The rhythm.
 * @param pathology - The ECG pathology of the patient; none when omitted.
 * @returns The golden file content.
 */
export function createGolden12(rhythm: PatientRhythm, pathology?: EcgPathology): Golden12File {
  const result = sampleEcgLeads({
    rhythm,
    ...(pathology === undefined ? {} : { pathology }),
    leads: [...ECG_LEADS],
    t0Ms: 0,
    count: GOLDEN_12_SAMPLE_COUNT,
    sampleRateHz: GOLDEN_12_SAMPLE_RATE_HZ,
  });
  return {
    rhythm,
    ...(pathology === undefined ? {} : { pathology }),
    t0Ms: 0,
    sampleRateHz: GOLDEN_12_SAMPLE_RATE_HZ,
    leads: {
      I: rounded(result, "I"),
      II: rounded(result, "II"),
      III: rounded(result, "III"),
      aVR: rounded(result, "aVR"),
      aVL: rounded(result, "aVL"),
      aVF: rounded(result, "aVF"),
      V1: rounded(result, "V1"),
      V2: rounded(result, "V2"),
      V3: rounded(result, "V3"),
      V4: rounded(result, "V4"),
      V5: rounded(result, "V5"),
      V6: rounded(result, "V6"),
    },
  };
}

/**
 * The samples of one lead of a 12-lead golden file.
 *
 * @param file - The file content.
 * @param lead - The lead.
 * @returns The samples in millivolts.
 */
export function leadOfGolden12(file: Golden12File, lead: EcgLead): readonly number[] {
  // A destructured computed key is a typed lookup of the 12 keys, not an index into unknown data.
  const { [lead]: samples } = file.leads;
  return samples;
}

/**
 * Path of the 12-lead golden file of a rhythm, relative to the repository root.
 *
 * @param rhythmId - Catalogue key.
 * @returns The path.
 */
export function golden12Path(rhythmId: string): string {
  return `${GOLDEN_12_DIRECTORY}/${rhythmId}.json`;
}

/**
 * Plans the 12-lead golden files, as JSON text before formatting: one per rhythm of
 * {@link GOLDEN_12_RHYTHM_IDS}, then one per entry of {@link GOLDEN_12_PATHOLOGY_FILES}.
 *
 * @returns Repository-relative path to the file content.
 */
export function planGolden12Files(): ReadonlyMap<string, string> {
  return new Map([
    ...GOLDEN_12_RHYTHM_IDS.map((id): [string, string] => [
      golden12Path(id),
      JSON.stringify(createGolden12(rhythmById(id, 0))),
    ]),
    ...GOLDEN_12_PATHOLOGY_FILES.map((file): [string, string] => [
      golden12PathologyPath(file),
      JSON.stringify(createGolden12(rhythmById(file.rhythmId, 0), golden12PathologyOf(file))),
    ]),
  ]);
}

/**
 * Path of the 12-lead golden file of a rhythm with a pathology, relative to the repository root.
 *
 * @param file - The rhythm and the pathology.
 * @returns The path, for example `.../golden-12/sinus-stemiProximalLad-4.5-acute.json`.
 */
export function golden12PathologyPath(file: Golden12PathologyFile): string {
  return `${GOLDEN_12_DIRECTORY}/${file.rhythmId}-${pathologyName(file.value)}.json`;
}

/**
 * The pathology of the snapshot form of a golden file with a pathology.
 *
 * @param file - The rhythm and the pathology.
 * @returns The pathology, in force from time 0.
 */
export function golden12PathologyOf(file: Golden12PathologyFile): EcgPathology {
  return pathologyOfValue(file.value);
}
