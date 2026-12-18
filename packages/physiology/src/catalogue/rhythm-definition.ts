import { z } from "zod";

import {
  MAX_ECG_AMPLITUDE_MV,
  MAX_RATE_BPM,
  PartialNumericVitalsSchema,
  RhythmCategorySchema,
  RhythmIdSchema,
  ShockAdvisoryDescriptorSchema,
  WaveformGeneratorSchema,
} from "@openresus/protocol";

import { findGeneratorProblems } from "./generator-params.js";

/**
 * Shape of a label key: the catalogue namespace `physiology`, a group
 * (`rhythm` or `preset`) and a camel-case name (`physiology.rhythm.sinus`).
 * Whether the key exists in the message catalogues is checked by the data
 * codegen.
 */
const LABEL_KEY_PATTERN = /^physiology\.(rhythm|preset)\.[a-z][A-Za-z0-9]*$/u;

/** Key of a message in the `physiology` catalogue. */
export const LabelKeySchema = z.string().regex(LABEL_KEY_PATTERN);

const rateBpm = z.number().min(0).max(MAX_RATE_BPM);

/** Lowest and highest rate an instructor may set for a rhythm, in beats per minute (bpm). */
export const RateRangeSchema = z
  .strictObject({
    minBpm: rateBpm,
    maxBpm: rateBpm,
  })
  .refine((range) => range.minBpm <= range.maxBpm, {
    message: "minBpm must not be above maxBpm",
  });

interface RhythmShape {
  readonly category: z.infer<typeof RhythmCategorySchema>;
  readonly defaultRateBpm: number | null;
  readonly rateRange: z.infer<typeof RateRangeSchema> | null;
  readonly shockAdvisory: z.infer<typeof ShockAdvisoryDescriptorSchema>;
  readonly generator: z.infer<typeof WaveformGeneratorSchema>;
}

function rateProblems(rhythm: RhythmShape): readonly string[] {
  const { defaultRateBpm, rateRange } = rhythm;
  if (defaultRateBpm === null || rateRange === null) {
    return defaultRateBpm === rateRange
      ? []
      : ["defaultRateBpm and rateRange must both be null or both be given"];
  }
  return defaultRateBpm >= rateRange.minBpm && defaultRateBpm <= rateRange.maxBpm
    ? []
    : ["defaultRateBpm must be inside rateRange"];
}

function descriptorProblems(rhythm: RhythmShape): readonly string[] {
  const pulseless = rhythm.category === "nonPerfusing";
  return rhythm.shockAdvisory.pulseless === pulseless
    ? []
    : ["shockAdvisory.pulseless must be true exactly for a nonPerfusing rhythm"];
}

/**
 * Entry of the rhythm catalogue (`packages/physiology/data/rhythms/*.yaml`).
 * Besides the fields the patient model uses (`id`, `category`,
 * `defaultRateBpm`, `defaultAmplitudeMv`, `generator`, `shockAdvisory`,
 * `defaultVitals`) it has the label key of the rhythm, the range of its rate
 * and whether an instructor can select it.
 */
export const RhythmDefinitionSchema = z
  .strictObject({
    /** Catalogue key of the rhythm (kebab-case). */
    id: RhythmIdSchema,
    /** Key of the rhythm's name in the `physiology` message catalogue. */
    labelKey: LabelKeySchema,
    /** Whether the rhythm produces cardiac output. */
    category: RhythmCategorySchema,
    /** Rate in beats per minute (bpm) when the command gives none; `null` for a rhythm without a rate. */
    defaultRateBpm: rateBpm.nullable(),
    /** Range of the rate in beats per minute (bpm); `null` exactly when `defaultRateBpm` is. */
    rateRange: RateRangeSchema.nullable(),
    /** Amplitude in millivolts (mV) when the command gives none. */
    defaultAmplitudeMv: z.number().min(0).max(MAX_ECG_AMPLITUDE_MV),
    /** Waveform generator and its parameters (see `GENERATOR_PARAM_SPECS`). */
    generator: WaveformGeneratorSchema,
    /** Descriptor for the shock advisory analysis of a device. */
    shockAdvisory: ShockAdvisoryDescriptorSchema,
    /** Vitals that apply with the rhythm. */
    defaultVitals: PartialNumericVitalsSchema,
    /** Whether the control panel offers the rhythm; `false` for generated rhythms such as `paced`. */
    selectable: z.boolean(),
  })
  .superRefine((rhythm, context) => {
    const problems = [
      ...rateProblems(rhythm),
      ...descriptorProblems(rhythm),
      ...findGeneratorProblems(rhythm.generator.id, rhythm.generator.params),
    ];
    for (const message of problems) {
      context.addIssue({ code: "custom", message });
    }
  });

/** A rhythm entry as the schema accepts it (plain strings instead of branded keys). */
export type RhythmDefinitionInput = z.input<typeof RhythmDefinitionSchema>;

/** A validated rhythm entry of the catalogue. */
export type CatalogueRhythm = z.infer<typeof RhythmDefinitionSchema>;
