import { PresetListResponseSchema } from "@openresus/protocol";
import type { PresetSummary } from "@openresus/protocol";

import type { HttpGet } from "../../services/app-services.js";

/** Preset ids that are the trend buttons, not states one can arm. */
const TREND_PRESET_IDS = new Set(["worsening", "improving"]);

/**
 * Loads the preset catalogue. A failure returns an empty list.
 *
 * @param httpGet - HTTP get of the app services.
 */
export async function loadPresets(httpGet: HttpGet): Promise<readonly PresetSummary[]> {
  try {
    const response = await httpGet("/api/presets");
    if (response.status !== 200) {
      return [];
    }
    const body: unknown = await response.json();
    const parsed = PresetListResponseSchema.safeParse(body);
    return parsed.success ? parsed.data.presets : [];
  } catch {
    // The catalogue is optional for first paint; what needs it stays empty.
    return [];
  }
}

/**
 * Finds a preset of the catalogue.
 *
 * @param presets - Full `GET /api/presets` list.
 * @param presetId - Catalogue key of the preset.
 * @returns The preset, or `undefined` while the list is empty or has no such preset.
 */
export function presetById(
  presets: readonly PresetSummary[],
  presetId: string,
): PresetSummary | undefined {
  return presets.find((preset) => preset.id === presetId);
}

/**
 * Catalogue presets that are states: everything except worsening/improving, in catalogue order.
 * "After the next shock" offers them (SO-08).
 *
 * @param presets - Full `GET /api/presets` list.
 */
export function gridPresetsOf(presets: readonly PresetSummary[]): readonly PresetSummary[] {
  return presets.filter((preset) => !TREND_PRESET_IDS.has(preset.id));
}
