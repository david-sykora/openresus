import type { Translator } from "@openresus/i18n";
import type { RhythmSummary } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/** The rate range of a rhythm as `GET /api/rhythms` lists it. */
export type RateRange = NonNullable<RhythmSummary["rateRange"]>;

/**
 * The range of the rhythm the heart rate channel compares with: only a perfusing rhythm with a
 * range, and not while the rate follows the rhythm ("by rhythm").
 *
 * @param rhythm - The rhythm of the patient; `undefined` before the first snapshot.
 * @param byRhythm - The heart rate follows the rhythm.
 */
export function rangeOfRhythm(
  rhythm: RhythmSummary | undefined,
  byRhythm: boolean,
): RateRange | undefined {
  if (rhythm?.category !== "perfusing" || byRhythm) {
    return undefined;
  }
  return rhythm.rateRange ?? undefined;
}

/**
 * The warning under a heart rate outside the range of the rhythm: "above the rhythm range (max
 * 100)" or "below the rhythm range (min 60)". The value itself is never limited.
 *
 * @param t - Translator.
 * @param range - The range of the rhythm.
 * @param value - The shown heart rate: the target of a press, else the snapshot.
 * @returns The line; `undefined` inside the range and when the value is unknown.
 */
export function rangeWarning(
  t: Translate,
  range: RateRange,
  value: number | null,
): string | undefined {
  if (value === null) {
    return undefined;
  }
  if (value > range.maxBpm) {
    return t("controlPanel.patient.aboveRange", { max: String(range.maxBpm) });
  }
  return value < range.minBpm
    ? t("controlPanel.patient.belowRange", { min: String(range.minBpm) })
    : undefined;
}
