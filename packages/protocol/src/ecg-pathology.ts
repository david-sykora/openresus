import { z } from "zod";

import { SessionTimeMsSchema } from "./identifiers.js";

/**
 * The ECG pathology presets of the acute coronary syndrome: `none` and the fifteen presets of
 * `docs/architecture/twelve-lead.md` section 5, in the order of the preset data. The clinical
 * content (vectors, corrections, targets) lives in the waveform engine's data; protocol keeps the
 * ids, ranges and defaults the control panel and the server need (ADR 0017).
 */
export const EcgPathologyPresetSchema = z.enum([
  "none",
  "stemiProximalLad",
  "stemiAnteroseptal",
  "stemiAnterolateral",
  "stemiHighLateral",
  "stemiInferiorRca",
  "stemiInferiorRcaRv",
  "stemiInferolateralLcx",
  "stemiPosterior",
  "deWinter",
  "hyperacuteT",
  "wellensA",
  "wellensB",
  "nsteLateral",
  "nsteInferior",
  "diffuseSubendocardial",
]);

/** The stage of an infarction; it applies to the STEMI presets only. */
export const EcgPathologyStageSchema = z.enum([
  "hyperacute",
  "acute",
  "evolved",
  "old",
  "reperfused",
]);

/** The ECG lead a preset's ST value refers to. */
export const EcgPathologyLeadSchema = z.enum([
  "I",
  "II",
  "III",
  "aVR",
  "aVL",
  "aVF",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
]);

/** A preset id of the pathology, or `none`. */
export type EcgPathologyPreset = z.infer<typeof EcgPathologyPresetSchema>;

/** A stage of an infarction. */
export type EcgPathologyStage = z.infer<typeof EcgPathologyStageSchema>;

/** An ECG lead name. */
export type EcgPathologyLead = z.infer<typeof EcgPathologyLeadSchema>;

/** The preset ids without `none`. */
export type EcgPathologyPresetId = Exclude<EcgPathologyPreset, "none">;

/** Whether the ST value of a preset is an elevation or the depth of a depression. */
export type EcgPathologyStDirection = "elevation" | "depression";

/** The group a preset belongs to: STEMI, STEMI equivalent or NSTE-ACS. */
export type EcgPathologyGroup = "stemi" | "equivalent" | "nste";

/** The adjustable ST value of a preset: default, range and step in millimetres (mm). */
export interface EcgPathologyStRange {
  /** The value a preset starts with. */
  readonly defaultMm: number;
  /** Lowest ST value. */
  readonly minMm: number;
  /** Highest ST value. */
  readonly maxMm: number;
  /** Grid of the ST value, counted from `minMm`. */
  readonly stepMm: number;
  /** `depression`: the value is the depth of a depression in the reference lead. */
  readonly direction: EcgPathologyStDirection;
}

/** What protocol knows about one preset. */
export interface EcgPathologyPresetInfo {
  /** The group of the preset. */
  readonly group: EcgPathologyGroup;
  /** The lead the ST value is stated in. */
  readonly referenceLead: EcgPathologyLead;
  /** The ST range, or `null` for a preset with a fixed shape (no ST value). */
  readonly st: EcgPathologyStRange | null;
}

/**
 * The presets in the order of the preset data (`preset-targets.json`; a test ties them). The ST
 * value of a `depression` preset is the depth of the depression (twelve-lead.md section 6 note).
 */
export const ECG_PATHOLOGY_PRESETS = {
  stemiProximalLad: {
    group: "stemi",
    referenceLead: "V3",
    st: { defaultMm: 4.5, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiAnteroseptal: {
    group: "stemi",
    referenceLead: "V2",
    st: { defaultMm: 3.5, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiAnterolateral: {
    group: "stemi",
    referenceLead: "V3",
    st: { defaultMm: 3, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiHighLateral: {
    group: "stemi",
    referenceLead: "aVL",
    st: { defaultMm: 1.5, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiInferiorRca: {
    group: "stemi",
    referenceLead: "III",
    st: { defaultMm: 2, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiInferiorRcaRv: {
    group: "stemi",
    referenceLead: "III",
    st: { defaultMm: 2.5, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiInferolateralLcx: {
    group: "stemi",
    referenceLead: "II",
    st: { defaultMm: 1.5, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "elevation" },
  },
  stemiPosterior: {
    group: "stemi",
    referenceLead: "V2",
    st: { defaultMm: 2, minMm: 0.5, maxMm: 10, stepMm: 0.5, direction: "depression" },
  },
  deWinter: {
    group: "equivalent",
    referenceLead: "V3",
    st: { defaultMm: 2, minMm: 0.5, maxMm: 5, stepMm: 0.5, direction: "depression" },
  },
  hyperacuteT: { group: "equivalent", referenceLead: "V2", st: null },
  wellensA: { group: "equivalent", referenceLead: "V2", st: null },
  wellensB: { group: "equivalent", referenceLead: "V2", st: null },
  nsteLateral: {
    group: "nste",
    referenceLead: "V5",
    st: { defaultMm: 1.5, minMm: 0.5, maxMm: 2, stepMm: 0.5, direction: "depression" },
  },
  nsteInferior: {
    group: "nste",
    referenceLead: "aVF",
    st: { defaultMm: 1, minMm: 0.5, maxMm: 5, stepMm: 0.5, direction: "depression" },
  },
  diffuseSubendocardial: {
    group: "nste",
    referenceLead: "V5",
    st: { defaultMm: 2.5, minMm: 0.5, maxMm: 5, stepMm: 0.5, direction: "depression" },
  },
} as const satisfies Readonly<Record<EcgPathologyPresetId, EcgPathologyPresetInfo>>;

/** The STEMI presets (group `stemi`): the only ones that have a stage. */
export const STEMI_PRESETS = [
  "stemiProximalLad",
  "stemiAnteroseptal",
  "stemiAnterolateral",
  "stemiHighLateral",
  "stemiInferiorRca",
  "stemiInferiorRcaRv",
  "stemiInferolateralLcx",
  "stemiPosterior",
] as const satisfies readonly EcgPathologyPresetId[];

/** The stage a STEMI preset starts with in the control panel. */
export const DEFAULT_ECG_PATHOLOGY_STAGE: EcgPathologyStage = "acute";

/** Tolerance of the step grid check, in steps. */
const STEP_GRID_TOLERANCE = 1e-9;

/** Why a pathology value is refused. */
export const ECG_PATHOLOGY_VALUE_MESSAGE =
  "an ECG pathology needs stMm within the range and on the step grid of a preset with an ST range, a stage for a STEMI preset, and neither for none and the fixed presets";

/** The three fields of a pathology value (rules in {@link isValidEcgPathologyValue}). */
interface EcgPathologyValueFields {
  readonly preset: EcgPathologyPreset;
  readonly stMm: number | null;
  readonly stage: EcgPathologyStage | null;
}

/**
 * Whether a preset is a STEMI preset (and so has a stage).
 *
 * @param preset - A preset id or `none`.
 * @returns `true` for the eight presets of group `stemi`.
 */
export function isStemiPreset(preset: EcgPathologyPreset): boolean {
  return STEMI_PRESETS.some((id) => id === preset);
}

/** The presets by id, for a lookup with a key that is not a literal. */
const PRESET_INFO: ReadonlyMap<string, EcgPathologyPresetInfo> = new Map(
  Object.entries(ECG_PATHOLOGY_PRESETS),
);

function isOnStepGrid(range: EcgPathologyStRange, stMm: number): boolean {
  const steps = (stMm - range.minMm) / range.stepMm;
  return Math.abs(steps - Math.round(steps)) <= STEP_GRID_TOLERANCE;
}

function isValidStValue(preset: EcgPathologyPreset, stMm: number | null): boolean {
  // `none` has no entry, and so no range.
  const range = PRESET_INFO.get(preset)?.st ?? null;
  if (range === null) {
    return stMm === null;
  }
  return stMm !== null && stMm >= range.minMm && stMm <= range.maxMm && isOnStepGrid(range, stMm);
}

/**
 * Whether the three fields of a pathology value fit together (PX-02): `none` has neither an ST
 * value nor a stage; a preset with an ST range has an ST value within it and on its step grid; a
 * fixed preset has no ST value; a STEMI preset has a stage and every other preset has none.
 *
 * @param value - The preset, ST value and stage.
 * @returns `true` when no field would be missing or ignored.
 */
export function isValidEcgPathologyValue(value: EcgPathologyValueFields): boolean {
  const hasStage = value.stage !== null;
  return isValidStValue(value.preset, value.stMm) && hasStage === isStemiPreset(value.preset);
}

/**
 * The pathology a command states (`setEcgPathology`, PX-02): all three fields are required, and a
 * value that would be ignored is refused.
 */
export const EcgPathologyValueSchema = z
  .strictObject({
    /** The preset, or `none` for no pathology. */
    preset: EcgPathologyPresetSchema,
    /** ST value in millimetres (mm) in the preset's reference lead; `null` where the preset has none. */
    stMm: z.number().nullable(),
    /** Stage of the infarction; `null` for every preset except the STEMI presets. */
    stage: EcgPathologyStageSchema.nullable(),
  })
  .refine(isValidEcgPathologyValue, { message: ECG_PATHOLOGY_VALUE_MESSAGE });

/**
 * The pathology in the patient snapshot: a value, the session time it was set and the
 * value before it, so that a beat in progress can finish with the previous value (ADR 0017).
 */
export const EcgPathologySchema = z
  .strictObject({
    ...EcgPathologyValueSchema.shape,
    /** Session time of the last change, in milliseconds. */
    sinceMs: SessionTimeMsSchema,
    /** The value before that change. */
    previous: EcgPathologyValueSchema,
  })
  .refine(isValidEcgPathologyValue, { message: ECG_PATHOLOGY_VALUE_MESSAGE });

/** The pathology a command states. */
export type EcgPathologyValue = z.infer<typeof EcgPathologyValueSchema>;

/** The pathology in the patient snapshot. */
export type EcgPathology = z.infer<typeof EcgPathologySchema>;

const INITIAL_ECG_PATHOLOGY = EcgPathologySchema.parse({
  preset: "none",
  stMm: null,
  stage: null,
  sinceMs: 0,
  previous: { preset: "none", stMm: null, stage: null },
});

/** The pathology of every new patient: none, since the start of the session. Frozen, as it is shared. */
export const NO_ECG_PATHOLOGY: EcgPathology = Object.freeze({
  ...INITIAL_ECG_PATHOLOGY,
  previous: Object.freeze(INITIAL_ECG_PATHOLOGY.previous),
});
