import { z } from "zod";

import {
  EcgPathologyLeadSchema,
  EcgPathologyPresetSchema,
  EcgPathologyStageSchema,
} from "@openresus/protocol";
import type { EcgPathologyPresetId } from "@openresus/protocol";

import { WaveformError } from "../../waveform-error.js";
import targetsJson from "./preset-targets.json" with { type: "json" };

import type { StShape } from "./layer-data.js";

/**
 * The typed loader of the preset data `preset-targets.json`: the
 * ST vectors, chest corrections, shapes, stage factors and clinical targets of the fifteen ACS
 * presets, parsed with a strict schema so that a changed or damaged file fails at load time. The
 * file is read only; the engine builds its layer table from this value and never copies a number.
 */

/** The vector components of the file are in millimetres: x left, y inferior, z anterior. */
const VectorSchema = z.tuple([z.number(), z.number(), z.number()]);

/** A number per lead, for each of the twelve leads. */
const AllLeadsSchema = z.strictObject({
  I: z.number(),
  II: z.number(),
  III: z.number(),
  aVR: z.number(),
  aVL: z.number(),
  aVF: z.number(),
  V1: z.number(),
  V2: z.number(),
  V3: z.number(),
  V4: z.number(),
  V5: z.number(),
  V6: z.number(),
});

/** A number per chest lead. */
const ChestLeadsSchema = z.strictObject({
  V1: z.number(),
  V2: z.number(),
  V3: z.number(),
  V4: z.number(),
  V5: z.number(),
  V6: z.number(),
});

/** The ST shapes of the file; every one is a shape the engine can draw ({@link StShape}). */
const StShapeSchema: z.ZodType<StShape> = z.enum([
  "concave",
  "straight",
  "straightOrConvex",
  "convex",
  "upsloping",
  "horizontalOrDownsloping",
]);

/** A tolerance of the file: `abs <a> mm + <b> % of the target`, as numbers. */
export interface TargetTolerance {
  /** The absolute part in millimetres. */
  readonly absMm: number;
  /** The relative part as a share of the target (0.05 for 5 %). */
  readonly share: number;
}

/** The words of a tolerance text around its two numbers: `abs <a> mm + <b> % of the target`. */
const TOLERANCE_WORDS = ["abs", "", "mm", "+", "", "%", "of", "the", "target"];

/** Parses a tolerance text of the file; an unknown wording is a schema error. */
const ToleranceSchema = z.string().transform((text, context): TargetTolerance => {
  const words = text.split(" ");
  const [, absText, , , percentText] = words;
  const absMm = Number(absText);
  const percent = Number(percentText);
  const known =
    words.length === TOLERANCE_WORDS.length &&
    words.every((word, index) => {
      const expected = TOLERANCE_WORDS.at(index);
      return expected === "" || word === expected;
    }) &&
    Number.isFinite(absMm) &&
    Number.isFinite(percent);
  if (!known) {
    context.addIssue({ code: "custom", message: `unknown tolerance wording '${text}'` });
    return z.NEVER;
  }
  return { absMm, share: percent / 100 };
});

const LeadSystemSchema = z.strictObject({
  vector: z.string(),
  limb: z.string(),
  chestDower: z.strictObject({
    V1: VectorSchema,
    V2: VectorSchema,
    V3: VectorSchema,
    V4: VectorSchema,
    V5: VectorSchema,
    V6: VectorSchema,
  }),
});

const StageSchema = z.strictObject({
  stFactor: z.number().positive(),
  stShape: StShapeSchema,
  st: z.string().min(1).optional(),
  t: z.string().min(1),
  q: z.string().min(1),
});

const PresetBaseShape = {
  label: z.string().min(1),
  referenceLead: EcgPathologyLeadSchema,
  stAdjustable: z.boolean(),
  defaultStMm: z.number().positive().nullable(),
  stRangeMm: z.tuple([z.number(), z.number(), z.number()]).nullable(),
  stVectorMm: VectorSchema,
  chestCorrectionMm: ChestLeadsSchema,
  /**
   * The part of the ST change of some chest leads that offsets the J level of the normal
   * template (the deepened depression targets of twelve-lead.md section 4): it is contained in
   * `chestCorrectionMm` and `stAtJMm`, and it does not scale with the ST value.
   */
  normalJOffsetMm: ChestLeadsSchema.optional(),
  stAtJMm: AllLeadsSchema,
};

/** A STEMI preset: stages and territory leads. */
const StemiPresetSchema = z.strictObject({
  ...PresetBaseShape,
  group: z.literal("stemi"),
  territoryLeads: z.array(EcgPathologyLeadSchema).min(1),
  stageOverrides: z.record(EcgPathologyStageSchema, z.string().min(1)).optional(),
});

/** A preset without stages: one ST shape and the T peak targets of the leads it names. */
const OtherPresetSchema = z.strictObject({
  ...PresetBaseShape,
  group: z.enum(["equivalent", "nste"]),
  stShape: StShapeSchema,
  tPeakMm: z.partialRecord(EcgPathologyLeadSchema, z.number()),
});

const PresetSchema = z
  .discriminatedUnion("group", [StemiPresetSchema, OtherPresetSchema])
  .refine(
    ({ stAdjustable, defaultStMm, stRangeMm }) =>
      stAdjustable === (defaultStMm !== null) && stAdjustable === (stRangeMm !== null),
    { message: "stAdjustable, defaultStMm and stRangeMm must agree" },
  );

const PresetIdSchema = EcgPathologyPresetSchema.exclude(["none"]);

const TargetsSchema = z.strictObject({
  $comment: z.string(),
  version: z.literal(1),
  leadSystem: LeadSystemSchema,
  tolerance: z.strictObject({ stAtJMm: ToleranceSchema, tPeakMm: ToleranceSchema }),
  stages: z.record(EcgPathologyStageSchema, StageSchema),
  presets: z.record(PresetIdSchema, PresetSchema),
});

/** The preset data, parsed. */
export type PresetTargets = z.infer<typeof TargetsSchema>;

/** One preset of the preset data. */
export type PresetTarget = PresetTargets["presets"][EcgPathologyPresetId];

/** One stage of the preset data. */
export type StageTarget = PresetTargets["stages"]["acute"];

/**
 * Parses the preset data with the strict schema.
 *
 * @param raw - The content of a preset data file.
 * @returns The typed value.
 * @throws {WaveformError} `INVALID_PRESET_DATA` when the data has a missing, extra or malformed field.
 */
export function parsePresetTargets(raw: unknown): PresetTargets {
  const result = TargetsSchema.safeParse(raw);
  if (!result.success) {
    const issue = result.error.issues.at(0);
    throw new WaveformError(
      "INVALID_PRESET_DATA",
      `preset-targets.json: ${issue?.path.join(".") ?? ""}: ${issue?.message ?? "invalid"}`,
    );
  }
  return result.data;
}

/** The preset data of the engine: `preset-targets.json`, validated at load time. */
export const PRESET_TARGETS: PresetTargets = parsePresetTargets(targetsJson);

/**
 * The tolerance of an ST value at J for a target.
 *
 * @param targets - The preset data.
 * @param targetMm - The target in millimetres.
 * @returns The allowed deviation in millimetres.
 */
export function stToleranceMm(targets: PresetTargets, targetMm: number): number {
  const { absMm, share } = targets.tolerance.stAtJMm;
  return absMm + share * Math.abs(targetMm);
}

/**
 * The tolerance of a T peak for a target.
 *
 * @param targets - The preset data.
 * @param targetMm - The target in millimetres.
 * @returns The allowed deviation in millimetres.
 */
export function tToleranceMm(targets: PresetTargets, targetMm: number): number {
  const { absMm, share } = targets.tolerance.tPeakMm;
  return absMm + share * Math.abs(targetMm);
}
