import { z } from "zod";

import {
  MAX_RATE_BPM,
  PartialNumericVitalsSchema,
  PresetIdSchema,
  RhythmIdSchema,
} from "@openresus/protocol";

import { LabelKeySchema } from "./rhythm-definition.js";

const step = z.number().min(-MAX_RATE_BPM).max(MAX_RATE_BPM);

/**
 * Relative changes of vitals: each named vital moves by the signed amount
 * from the value it is heading to, within its physiological range. Units are
 * those of the vital (bpm, mmHg, breaths per minute).
 */
export const VitalStepsSchema = z
  .strictObject({
    hr: step,
    spo2: step,
    systolic: step,
    diastolic: step,
    mean: step,
    etco2: step,
    rr: step,
    temperatureC: step,
    perfusionIndex: step,
    cohb: step,
    methb: step,
  })
  .partial();

/** Flags a preset sets (at once). */
export const PresetFlagsSchema = z.strictObject({
  cprInProgress: z.boolean().optional(),
  motion: z.boolean().optional(),
  ecgNoise: z.boolean().optional(),
});

/**
 * Entry of the preset catalogue (`packages/physiology/data/presets/*.yaml`): a
 * named combination of rhythm, vitals and flags. A preset with `vitalSteps`
 * moves the current vitals by relative amounts (the trend presets).
 */
export const PresetDefinitionSchema = z
  .strictObject({
    /** Key of the preset (kebab-case). */
    id: PresetIdSchema,
    /** Key of the preset's name in the `physiology` message catalogue. */
    labelKey: LabelKeySchema,
    /** Rhythm the preset switches to; absent when the preset keeps the current rhythm. */
    rhythmId: RhythmIdSchema.optional(),
    /** Rate of that rhythm in beats per minute (bpm); the rhythm's default when absent. */
    rateBpm: z.number().min(0).max(MAX_RATE_BPM).optional(),
    /** Vitals the preset moves to. */
    vitals: PartialNumericVitalsSchema,
    /** Relative changes of the current vitals. */
    vitalSteps: VitalStepsSchema.optional(),
    /** Flags the preset sets. */
    flags: PresetFlagsSchema.optional(),
    /** Shape of the vitals transition; linear when absent. */
    easing: z.enum(["linear", "easeInOut"]).optional(),
  })
  .refine((preset) => preset.rateBpm === undefined || preset.rhythmId !== undefined, {
    message: "rateBpm needs a rhythmId",
  });

/** Relative changes of vitals. */
export type VitalSteps = z.infer<typeof VitalStepsSchema>;

/** A preset entry as the schema accepts it (plain strings instead of branded keys). */
export type PresetDefinitionInput = z.input<typeof PresetDefinitionSchema>;

/** A validated preset entry of the catalogue. */
export type CataloguePreset = z.infer<typeof PresetDefinitionSchema>;
