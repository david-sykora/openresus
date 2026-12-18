import type { Translator } from "@openresus/i18n";
import type { RhythmSummary } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * The line under the name of a rhythm tile (MX-30): "pulse · 60–100/min" for a perfusing
 * rhythm with a range, "pulse" for one without, "no pulse" for a rhythm without perfusion.
 *
 * @param t - Translator.
 * @param rhythm - The rhythm as `GET /api/rhythms` lists it.
 */
export function rhythmTileSubtitle(t: Translate, rhythm: RhythmSummary): string {
  if (rhythm.category !== "perfusing") {
    return t("controlPanel.patient.tileNoPulse");
  }
  const range = rhythm.rateRange;
  return range === null
    ? t("controlPanel.patient.tilePerfusing")
    : t("controlPanel.patient.tilePerfusingRange", {
        min: String(range.minBpm),
        max: String(range.maxBpm),
      });
}
