import { ECG_PATHOLOGY_PRESETS, STEMI_PRESETS } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyPresetId, EcgPathologyStage } from "@openresus/protocol";

import { pathologyOf } from "./layer-fixtures.test-support.js";
import { NORMAL_READING, readingOf, stChangeMm } from "./preset-readings.test-support.js";

import type { LeadValues } from "../measure/criteria.test-support.js";
import type { LayerTable } from "./layer-data.js";
import type { Reading } from "./preset-readings.test-support.js";

/**
 * A preset in a stage at an ST value, measured once: the context of the rules of the preset
 * tests (not exported from the package).
 */

/** The stage the tests use for a STEMI preset unless a rule names another. */
const TEST_STAGE: EcgPathologyStage = "acute";

/** What differs from the default measurement of a preset. */
export interface ContextOptions {
  /** The stage; acute for a STEMI preset when omitted. */
  readonly stage?: EcgPathologyStage;
  /** The ST value in millimetres; the default of the preset when omitted. */
  readonly stMm?: number;
}

/** A measured preset. */
export interface PresetContext {
  /** The preset. */
  readonly id: EcgPathologyPresetId;
  /** The stage; `null` for a preset without stages. */
  readonly stage: EcgPathologyStage | null;
  /** The ST value in millimetres; `null` for a preset without one. */
  readonly stMm: number | null;
  /** The pathology that was measured. */
  readonly pathology: EcgPathology;
  /** The readings of the beat with the pathology. */
  readonly reading: Reading;
  /** The readings of the beat without it. */
  readonly normal: Reading;
  /** What the pathology adds to the ST level at J, in millimetres by lead. */
  readonly change: LeadValues;
}

/**
 * Whether a preset is a STEMI preset.
 *
 * @param id - The preset.
 * @returns `true` for the eight presets with stages.
 */
export function isStemi(id: EcgPathologyPresetId): boolean {
  return STEMI_PRESETS.some((stemi) => stemi === id);
}

/**
 * The context of a preset.
 *
 * @param id - The preset.
 * @param options - The stage (acute for a STEMI preset) and the ST value (the default of the preset).
 * @param table - The layer data; the production table when omitted.
 * @returns The measured preset.
 */
export function contextOf(
  id: EcgPathologyPresetId,
  options: ContextOptions = {},
  table?: LayerTable,
): PresetContext {
  const { [id]: info } = ECG_PATHOLOGY_PRESETS;
  const stage = isStemi(id) ? (options.stage ?? TEST_STAGE) : null;
  const stMm = info.st === null ? null : (options.stMm ?? info.st.defaultMm);
  const pathology = pathologyOf(id, stMm, stage);
  const reading = readingOf(pathology, table);
  return {
    id,
    stage,
    stMm,
    pathology,
    reading,
    normal: NORMAL_READING,
    change: stChangeMm(reading),
  };
}
