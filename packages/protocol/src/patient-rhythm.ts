import { z } from "zod";

import { GeneratorIdSchema, RhythmIdSchema } from "./catalogue-ids.js";
import { SessionTimeMsSchema } from "./identifiers.js";

/** Highest accepted heart or rhythm rate in beats per minute. */
export const MAX_RATE_BPM = 300;

/** Highest accepted ECG amplitude (peak to peak or scale factor) in millivolts. */
export const MAX_ECG_AMPLITUDE_MV = 30;

/** Highest rate of the electrical activity the shock advisory analysis looks at, in beats per minute. */
export const MAX_ADVISORY_RATE_BPM = 600;

/** Longest QRS duration a shock advisory descriptor may state, in milliseconds. */
export const MAX_ADVISORY_QRS_MS = 500;

/** Parameter value of a waveform generator: a number, a string or a boolean. */
export const GeneratorParamValueSchema = z.union([z.number(), z.string(), z.boolean()]);

/**
 * Descriptor of the waveform generator that draws a rhythm: the generator key
 * and its parameters (name to number, string or boolean). The generator-specific
 * validation of the parameters lives in the `waveforms` package.
 */
export const WaveformGeneratorSchema = z.strictObject({
  id: GeneratorIdSchema,
  params: z.record(z.string(), GeneratorParamValueSchema),
});

/**
 * What the shock advisory analysis of a device needs to know about the
 * electrical activity of a rhythm.
 */
export const ShockAdvisoryDescriptorSchema = z.strictObject({
  /** Peak-to-peak amplitude in millivolts (mV). */
  peakToPeakMv: z.number().min(0).max(MAX_ECG_AMPLITUDE_MV),
  /** Rate of the electrical activity in beats per minute (bpm). */
  rateBpm: z.number().min(0).max(MAX_ADVISORY_RATE_BPM),
  /** QRS duration in milliseconds (ms). */
  qrsMs: z.number().min(0).max(MAX_ADVISORY_QRS_MS),
  /** Whether the rhythm is pulseless (no cardiac output). */
  pulseless: z.boolean(),
});

/** Whether a rhythm produces cardiac output. */
export const RhythmCategorySchema = z.enum(["perfusing", "nonPerfusing"]);

/**
 * The rhythm of the patient, self-contained: a device draws the ECG from this
 * alone and never needs the rhythm catalogue.
 */
export const PatientRhythmSchema = z.strictObject({
  /** Catalogue key of the rhythm. */
  id: RhythmIdSchema,
  /** Whether the rhythm is perfusing or non-perfusing. */
  category: RhythmCategorySchema,
  /** Waveform generator and its parameters. */
  generator: WaveformGeneratorSchema,
  /** Rhythm rate in beats per minute (bpm); `null` for rhythms without a rate (for example asystole). */
  rateBpm: z.number().min(0).max(MAX_RATE_BPM).nullable(),
  /** Amplitude scale of the rhythm in millivolts (mV). */
  amplitudeMv: z.number().min(0).max(MAX_ECG_AMPLITUDE_MV),
  /** Seed of the waveform generation (unsigned 32-bit integer); changes only when the rhythm changes. */
  seed: z.uint32(),
  /** Session time at which the rhythm started, in milliseconds. */
  startedAtMs: SessionTimeMsSchema,
  /** Descriptor for the shock advisory analysis. */
  shockAdvisory: ShockAdvisoryDescriptorSchema,
});

/** Value of a waveform generator parameter. */
export type GeneratorParamValue = z.infer<typeof GeneratorParamValueSchema>;

/** Waveform generator descriptor. */
export type WaveformGenerator = z.infer<typeof WaveformGeneratorSchema>;

/** Shock advisory descriptor. */
export type ShockAdvisoryDescriptor = z.infer<typeof ShockAdvisoryDescriptorSchema>;

/** Whether a rhythm is perfusing or non-perfusing. */
export type RhythmCategory = z.infer<typeof RhythmCategorySchema>;

/** The rhythm of the patient as clients see it. */
export type PatientRhythm = z.infer<typeof PatientRhythmSchema>;
