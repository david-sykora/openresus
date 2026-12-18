import {
  DEFAULT_ECG_PATHOLOGY_STAGE,
  ECG_PATHOLOGY_PRESETS,
  isStemiPreset,
} from "@openresus/protocol";
import type {
  EcgPathology,
  EcgPathologyPreset,
  EcgPathologyPresetInfo,
  EcgPathologyStRange,
  EcgPathologyValue,
  PatientRhythm,
} from "@openresus/protocol";

/** The ST control of a preset: its range and the lead the value refers to. */
export interface StControl {
  readonly range: EcgPathologyStRange;
  readonly lead: string;
}

/** The presets by id, for a lookup with a key that is not a literal. */
const PRESET_INFO: ReadonlyMap<string, EcgPathologyPresetInfo> = new Map(
  Object.entries(ECG_PATHOLOGY_PRESETS),
);

/**
 * What protocol knows about a preset.
 *
 * @param preset - A preset or `none`.
 * @returns The group, reference lead and ST range; `undefined` for `none`.
 */
export function presetInfoOf(preset: EcgPathologyPreset): EcgPathologyPresetInfo | undefined {
  return PRESET_INFO.get(preset);
}

/**
 * The ST control of a preset (IC-03).
 *
 * @param preset - The preset or `none`.
 * @returns The range and reference lead; `null` for `none` and the fixed presets.
 */
export function stControlOf(preset: EcgPathologyPreset): StControl | null {
  const info = presetInfoOf(preset);
  const range = info?.st ?? null;
  return info === undefined || range === null ? null : { range, lead: info.referenceLead };
}

/**
 * The command that chooses a preset (IC-02): the default ST value of the preset (or `null`), and for
 * a STEMI preset the current stage when the pattern before was a STEMI preset, else `acute`.
 *
 * @param chosen - The preset the instructor picked, or `none`.
 * @param current - The pathology now.
 */
export function valueOfChosenPreset(
  chosen: EcgPathologyPreset,
  current: EcgPathologyValue,
): EcgPathologyValue {
  let stage: EcgPathologyValue["stage"] = null;
  if (isStemiPreset(chosen)) {
    const carried = isStemiPreset(current.preset) ? current.stage : null;
    stage = carried ?? DEFAULT_ECG_PATHOLOGY_STAGE;
  }
  return { preset: chosen, stMm: stControlOf(chosen)?.range.defaultMm ?? null, stage };
}

/**
 * The command that sets the ST value of the current preset (IC-03).
 *
 * @param current - The pathology now.
 * @param stMm - The new ST value.
 */
export function valueOfSt(current: EcgPathologyValue, stMm: number): EcgPathologyValue {
  return { preset: current.preset, stMm, stage: current.stage };
}

/**
 * The command that sets the stage of the current preset (IC-04).
 *
 * @param current - The pathology now.
 * @param stage - The new stage.
 */
export function valueOfStage(
  current: EcgPathologyValue,
  stage: NonNullable<EcgPathologyValue["stage"]>,
): EcgPathologyValue {
  return { preset: current.preset, stMm: current.stMm, stage };
}

/** The generators whose beats take the pathology (twelve-lead.md section 4). */
const SHOWING_GENERATORS: ReadonlySet<string> = new Set([
  "av-block-1",
  "wenckebach",
  "mobitz-2",
  "atrial-fibrillation",
  "atrial-flutter",
  "svt",
  "junctional",
]);

/**
 * Whether the pathology shows with the current rhythm (IC-06): the sinus generator with the normal
 * morphology and the generators of the atrial and junctional rhythms and the AV blocks 1 and 2 do;
 * bundle-branch block, ventricular, paced, third-degree block, fibrillation and asystole do not. A
 * generator the table does not list is taken as not showing.
 *
 * @param rhythm - The rhythm of the snapshot.
 */
export function rhythmShowsPathology(rhythm: Pick<PatientRhythm, "generator">): boolean {
  const { id, params } = rhythm.generator;
  if (id === "sinus") {
    return params["morphology"] === "normal";
  }
  return SHOWING_GENERATORS.has(id);
}

/**
 * Whether the card says the pathology is not shown (IC-06): a preset is set and the rhythm does not
 * show it.
 *
 * @param pathology - The pathology of the snapshot.
 * @param rhythm - The rhythm of the snapshot.
 */
export function pathologyHidden(
  pathology: Pick<EcgPathology, "preset">,
  rhythm: Pick<PatientRhythm, "generator">,
): boolean {
  return pathology.preset !== "none" && !rhythmShowsPathology(rhythm);
}
