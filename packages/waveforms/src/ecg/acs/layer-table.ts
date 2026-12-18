import { ECG_PATHOLOGY_PRESETS } from "@openresus/protocol";
import type { EcgPathologyValue } from "@openresus/protocol";

import { ACS_MODEL_DATA } from "./acs-layer-data.js";
import { buildLayerTable } from "./layer-build.js";
import { PRESET_TARGETS } from "./preset-targets.js";

import type { LayerSet, LayerTable } from "./layer-data.js";

/**
 * The layer data of the fifteen presets and their stages: the preset data
 * (`preset-targets.json`, through its typed loader) and the model data of the engine
 * (`acs-layer-data.ts`), joined by {@link buildLayerTable}.
 */
export const ACS_LAYER_TABLE: LayerTable = buildLayerTable(PRESET_TARGETS, ACS_MODEL_DATA);

/**
 * The layer set of a pathology value.
 *
 * @param table - The layer data.
 * @param value - Preset, ST value and stage.
 * @returns The set of the preset and stage, or `undefined` for `none` and for a preset or stage
 *   the table has no layers for.
 */
export function layerSetOf(table: LayerTable, value: EcgPathologyValue): LayerSet | undefined {
  if (value.preset === "none") {
    return undefined;
  }
  const data = table[value.preset];
  return value.stage === null ? data.natural : data.stages?.[value.stage];
}

/**
 * The ST value over the default ST value of the preset: the factor of the ST layer that does not
 * depend on the stage, and the factor of a T pulse coupled to the ST layer. It is 1 where
 * the value has no ST value.
 *
 * @param value - Preset, ST value and stage.
 * @returns The factor.
 */
export function stValueFactorOf(value: EcgPathologyValue): number {
  const defaultMm =
    value.preset === "none" ? undefined : ECG_PATHOLOGY_PRESETS[value.preset].st?.defaultMm;
  return value.stMm === null || defaultMm === undefined ? 1 : value.stMm / defaultMm;
}

/**
 * The stage factor of the ST layer for a pathology value: the factor of the layer set, 1 where the
 * value has no stage. It alone scales the normal J offset of the ST layer.
 *
 * @param value - Preset, ST value and stage.
 * @param set - The layer set of that preset and stage.
 * @returns The factor.
 */
export function stStageFactorOf(value: EcgPathologyValue, set: LayerSet): number {
  return value.stage === null ? 1 : set.stFactor;
}

/**
 * The factor of the ST layer and its chest correction (without the normal J offset) for a
 * pathology value: the ST value over the default ST value of the preset, times the stage factor of
 * the layer set. Either part is 1 where the value has no ST value or no stage.
 *
 * @param value - Preset, ST value and stage.
 * @param set - The layer set of that preset and stage.
 * @returns The factor.
 */
export function stScaleOf(value: EcgPathologyValue, set: LayerSet): number {
  return stValueFactorOf(value) * stStageFactorOf(value, set);
}
