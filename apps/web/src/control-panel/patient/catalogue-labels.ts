import type { TranslationKey, Translator } from "@openresus/i18n";

/** Translates one key. */
type Translate = Translator["t"];

/** Preset names `GET /api/presets` can point at. */
const PRESET_LABELS = [
  "physiology.preset.normal",
  "physiology.preset.pea",
  "physiology.preset.pvt",
  "physiology.preset.vf",
  "physiology.preset.asystole",
  "physiology.preset.rosc",
  "physiology.preset.worsening",
  "physiology.preset.improving",
] as const satisfies readonly TranslationKey[];

/**
 * The preset name for a catalogue label key, when this panel knows it.
 *
 * @param t - Translator.
 * @param labelKey - Key from the preset summary.
 */
export function presetName(t: Translate, labelKey: string): string | undefined {
  const key = PRESET_LABELS.find((item) => item === labelKey);
  return key === undefined ? undefined : t(key);
}
