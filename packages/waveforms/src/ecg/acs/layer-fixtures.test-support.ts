import {
  ECG_PATHOLOGY_PRESETS,
  EcgPathologyPresetSchema,
  EcgPathologySchema,
  EcgPathologyStageSchema,
  STEMI_PRESETS,
} from "@openresus/protocol";
import type {
  EcgPathology,
  EcgPathologyPresetId,
  EcgPathologyStage,
  PatientRhythm,
} from "@openresus/protocol";

import { ECG_LEADS, isLimbLead } from "../ecg-lead.js";
import { parseEcgLeadsInput } from "../ecg-leads-input.js";
import { renderLeads } from "../ecg-render.js";
import { projectOnLead } from "../heart-vector.js";
import { leadRecord, leadValue } from "../measure/beat-fixtures.test-support.js";
import { ACS_LAYER_TABLE } from "./layer-table.js";

import type { EcgLead } from "../ecg-lead.js";
import type { EcgLeadsSampleInput } from "../ecg-leads-input.js";
import type { EcgOverlays } from "../ecg-overlays.js";
import type { HeartVector } from "../heart-vector.js";
import type { ChestCorrectionsMm, LayerSet, LayerTable, PresetLayerData } from "./layer-data.js";

/**
 * Test helpers of the ACS layer tests (not exported from the package): a layer set to test the
 * mechanics with, a table that holds it, and the difference between the signal with and without
 * the pathology (`d(t)`). The ST vector and the chest corrections are the values of the
 * preset `stemiProximalLad` in twelve-lead.md section 5.2 (the y component rounded to -2 instead of
 * -2.02); the tests do not check them against the clinical targets, which the preset tests do.
 */

/** The preset id the test layers are filed under; it has a stage and an ST range of 0.5 to 10 mm (default 4.5 mm). */
export const TEST_PRESET: EcgPathologyPresetId = "stemiProximalLad";

/** A second preset id, for the layers of a previous value. */
export const OTHER_PRESET: EcgPathologyPresetId = "stemiInferiorRca";

/** A preset id without stages and without an ST value. */
export const FIXED_PRESET: EcgPathologyPresetId = "hyperacuteT";

/** The default ST value of {@link TEST_PRESET} in millimetres. */
export const TEST_DEFAULT_ST_MM = 4.5;

/** The ST vector of the test layer in millimetres at the default ST value. */
export const TEST_ST_VECTOR_MM: HeartVector = { x: 0.5, y: -2, z: 3.25 };

/** The chest corrections of the test layer in millimetres. */
export const TEST_CHEST_MM: ChestCorrectionsMm = {
  V1: 0.1,
  V2: -0.2,
  V3: 0.11,
  V4: 0.2,
  V5: 0.41,
  V6: 0.49,
};

/** No chest correction. */
export const NO_CHEST_MM: ChestCorrectionsMm = { V1: 0, V2: 0, V3: 0, V4: 0, V5: 0, V6: 0 };

/** A layer set with all three layers and chest corrections, for the tests of gating, identities and the change per beat. */
export const FULL_LAYERS: LayerSet = {
  stFactor: 1,
  st: { vectorMm: TEST_ST_VECTOR_MM, chestCorrectionMm: TEST_CHEST_MM, shape: "convex" },
  t: {
    pulses: [
      {
        vectorMm: { x: 5, y: 3, z: 6 },
        offsetMs: -30,
        widthFactor: 1,
        chestCorrectionMm: { V1: 0.5, V2: 1, V3: -1, V4: 0.5, V5: 0, V6: -0.5 },
      },
      {
        vectorMm: { x: -4, y: 1, z: -2 },
        offsetMs: 60,
        widthFactor: 1.3,
        chestCorrectionMm: NO_CHEST_MM,
      },
    ],
  },
  qr: { vectorMm: { x: -6, y: 4, z: -3 } },
};

/** A second full layer set, different from {@link FULL_LAYERS}, for the layers of a previous value. */
export const OTHER_LAYERS: LayerSet = {
  stFactor: 1,
  st: { vectorMm: { x: -1, y: 2.5, z: -1 }, chestCorrectionMm: NO_CHEST_MM, shape: "straight" },
  t: {
    pulses: [
      {
        vectorMm: { x: -3, y: -2, z: 1 },
        offsetMs: 0,
        widthFactor: 1,
        chestCorrectionMm: NO_CHEST_MM,
      },
    ],
  },
};

/** A table with the given layer data for some presets and empty data for every other. */
export function tableOf(
  entries: Partial<Readonly<Record<EcgPathologyPresetId, PresetLayerData>>>,
): LayerTable {
  return { ...ACS_LAYER_TABLE, ...entries };
}

/** A table that files one layer set under a stage of {@link TEST_PRESET}. */
export function stageTable(stage: EcgPathologyStage, set: LayerSet): LayerTable {
  return tableOf({ [TEST_PRESET]: { stages: { [stage]: set } } });
}

/**
 * A pathology of the snapshot form.
 *
 * @param preset - The preset.
 * @param stMm - ST value; `null` where the preset has none.
 * @param stage - The stage; `null` where the preset has none.
 * @param sinceMs - Session time of the change.
 * @param previous - The value before the change; `none` when omitted.
 * @returns The validated pathology.
 */
export function pathologyOf(
  preset: EcgPathologyPresetId,
  stMm: number | null,
  stage: EcgPathologyStage | null,
  sinceMs = 0,
  previous: EcgPathology["previous"] = { preset: "none", stMm: null, stage: null },
): EcgPathology {
  return EcgPathologySchema.parse({ preset, stMm, stage, sinceMs, previous });
}

/** The acute stage of the test preset at its default ST value, in force from the start. */
export const TEST_PATHOLOGY: EcgPathology = pathologyOf(TEST_PRESET, TEST_DEFAULT_ST_MM, "acute");

/** The query of {@link differences}: a window of a rhythm with and without a pathology. */
export interface DifferenceQuery {
  readonly rhythm: PatientRhythm;
  readonly pathology: EcgPathology;
  readonly table: LayerTable;
  readonly t0Ms: number;
  readonly count: number;
  readonly sampleRateHz: number;
  /** The overlays of the query; none when omitted. */
  readonly overlays?: EcgOverlays;
}

/**
 * The twelve leads of a window in double precision (`renderLeads`), with or without a pathology.
 *
 * @param input - Rhythm, window and optionally the pathology (`sampleEcgLeads` fields without `leads`).
 * @param table - The layer data.
 * @returns One array per lead.
 */
export function renderAll(
  input: Omit<EcgLeadsSampleInput, "leads">,
  table: LayerTable,
): Readonly<Record<EcgLead, Float64Array>> {
  const parsed = parseEcgLeadsInput({ ...input, leads: [...ECG_LEADS] });
  const arrays = renderLeads(parsed, ECG_LEADS, table);
  return leadRecord((lead) => arrays.at(ECG_LEADS.indexOf(lead)) ?? new Float64Array(0));
}

/**
 * `d(t)` of every lead: the signal with the pathology minus the signal without it (same rhythm,
 * window and overlays), in millivolts.
 *
 * @param query - The window and the pathology.
 * @returns One array per lead.
 */
export function differences(query: DifferenceQuery): Readonly<Record<EcgLead, Float64Array>> {
  const window = {
    rhythm: query.rhythm,
    t0Ms: query.t0Ms,
    count: query.count,
    sampleRateHz: query.sampleRateHz,
    ...(query.overlays === undefined ? {} : { overlays: query.overlays }),
  };
  const without = renderAll(window, query.table);
  const withPathology = renderAll({ ...window, pathology: query.pathology }, query.table);
  return leadRecord((lead) => {
    const { [lead]: before } = without;
    const { [lead]: after } = withPathology;
    return after.map((value, index) => value - (before.at(index) ?? 0));
  });
}

/**
 * The change at the J point that a vector and a chest correction give a lead: the projection of
 * the vector plus the correction (chest leads only), in millimetres.
 *
 * @param vectorMm - The ST vector in millimetres.
 * @param chestMm - The chest corrections in millimetres.
 * @param lead - The lead.
 * @returns The change in millimetres.
 */
export function expectedStMm(
  vectorMm: HeartVector,
  chestMm: ChestCorrectionsMm,
  lead: EcgLead,
): number {
  const projection = projectOnLead(vectorMm, lead);
  if (isLimbLead(lead)) {
    return projection;
  }
  // A destructured computed key is a typed lookup of the six chest leads.
  const { [lead]: correction } = chestMm;
  return projection + correction;
}

/**
 * The largest violation of Einthoven's and Goldberger's identities (I + III = II, aVR + aVL + aVF
 * = 0) over the samples that `skip` does not exclude, in millivolts.
 *
 * @param leads - The samples of the twelve leads.
 * @param skip - Tells the samples to leave out (the amplifier samples); none when omitted.
 * @returns The largest absolute residue.
 */
export function identityResidue(
  leads: Readonly<Record<EcgLead, Float64Array>>,
  skip: (index: number) => boolean = () => false,
): number {
  const at = (lead: EcgLead, index: number): number =>
    leadValue(leads, lead).at(index) ?? Number.NaN;
  return Array.from({ length: leads.I.length }, (_, index) =>
    skip(index)
      ? 0
      : Math.max(
          Math.abs(at("I", index) + at("III", index) - at("II", index)),
          Math.abs(at("aVR", index) + at("aVL", index) + at("aVF", index)),
        ),
  ).reduce((worst, residue) => Math.max(worst, residue), 0);
}

/** The ids of the fifteen presets, in the order of the preset data. */
export const PRESET_IDS: readonly EcgPathologyPresetId[] = EcgPathologyPresetSchema.exclude([
  "none",
]).options;

/** A preset in a stage (or in its natural state) at its default ST value, in force from the start. */
export interface PresetCase {
  /** The preset and stage as the tests name them. */
  readonly label: string;
  /** The pathology. */
  readonly pathology: EcgPathology;
}

/**
 * The 47 cases of the real preset data: each of the seven presets without stages, and each of
 * the eight STEMI presets in each of the five stages, at the default ST value.
 */
export const PRESET_CASES: readonly PresetCase[] = PRESET_IDS.flatMap((id) => {
  const { [id]: info } = ECG_PATHOLOGY_PRESETS;
  const stMm = info.st === null ? null : info.st.defaultMm;
  return STEMI_PRESETS.some((stemi) => stemi === id)
    ? EcgPathologyStageSchema.options.map((stage) => ({
        label: `${id} ${stage}`,
        pathology: pathologyOf(id, stMm, stage),
      }))
    : [{ label: id, pathology: pathologyOf(id, stMm, null) }];
});
