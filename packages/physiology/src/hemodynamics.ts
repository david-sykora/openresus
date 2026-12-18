import { PresetIdSchema } from "@openresus/protocol";
import type { Hemodynamics, PresetId } from "@openresus/protocol";

/**
 * The preset whose vitals each hemodynamic state sets (RP-05, RP-07): `normal` for `stable`
 * and `rosc` for `unstable`.
 */
const STABLE_PRESET_ID = PresetIdSchema.parse("normal");
const UNSTABLE_PRESET_ID = PresetIdSchema.parse("rosc");

/**
 * The preset a `setHemodynamics` command applies.
 *
 * @param value - The hemodynamic state.
 * @returns The key of its preset in the catalogue.
 */
export function hemodynamicsPresetId(value: Hemodynamics): PresetId {
  return value === "stable" ? STABLE_PRESET_ID : UNSTABLE_PRESET_ID;
}
