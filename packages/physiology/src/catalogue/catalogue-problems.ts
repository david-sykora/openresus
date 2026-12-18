import type { CataloguePreset } from "./preset-definition.js";
import type { CatalogueRhythm } from "./rhythm-definition.js";

const RHYTHM_LABEL_PREFIX = "physiology.rhythm.";
const PRESET_LABEL_PREFIX = "physiology.preset.";

function duplicates(values: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      repeated.add(value);
    }
    seen.add(value);
  }
  return [...repeated];
}

function rhythmProblems(rhythms: readonly CatalogueRhythm[]): readonly string[] {
  const wrongGroup = rhythms
    .filter((rhythm) => !rhythm.labelKey.startsWith(RHYTHM_LABEL_PREFIX))
    .map((rhythm) => `rhythm '${rhythm.id}': labelKey must start with ${RHYTHM_LABEL_PREFIX}`);
  return [
    ...duplicates(rhythms.map((rhythm) => rhythm.id)).map((id) => `duplicate rhythm id '${id}'`),
    ...duplicates(rhythms.map((rhythm) => rhythm.labelKey)).map(
      (key) => `duplicate rhythm labelKey '${key}'`,
    ),
    ...wrongGroup,
  ];
}

function presetRateProblem(
  preset: CataloguePreset,
  rhythm: CatalogueRhythm | undefined,
): string | undefined {
  const rate = preset.rateBpm;
  const range = rhythm?.rateRange;
  if (rate === undefined || range === undefined || range === null) {
    return undefined;
  }
  return rate >= range.minBpm && rate <= range.maxBpm
    ? undefined
    : `preset '${preset.id}': rateBpm ${String(rate)} is outside the rate range of rhythm '${rhythm?.id ?? ""}'`;
}

function presetReferenceProblems(
  presets: readonly CataloguePreset[],
  rhythms: readonly CatalogueRhythm[],
): readonly string[] {
  const byId = new Map(rhythms.map((rhythm) => [String(rhythm.id), rhythm]));
  return presets.flatMap((preset) => {
    if (preset.rhythmId === undefined) {
      return [];
    }
    const rhythm = byId.get(preset.rhythmId);
    if (rhythm === undefined) {
      return [`preset '${preset.id}': unknown rhythm '${preset.rhythmId}'`];
    }
    const rateProblem = presetRateProblem(preset, rhythm);
    return rateProblem === undefined ? [] : [rateProblem];
  });
}

function presetProblems(
  presets: readonly CataloguePreset[],
  rhythms: readonly CatalogueRhythm[],
): readonly string[] {
  const wrongGroup = presets
    .filter((preset) => !preset.labelKey.startsWith(PRESET_LABEL_PREFIX))
    .map((preset) => `preset '${preset.id}': labelKey must start with ${PRESET_LABEL_PREFIX}`);
  return [
    ...duplicates(presets.map((preset) => preset.id)).map((id) => `duplicate preset id '${id}'`),
    ...duplicates(presets.map((preset) => preset.labelKey)).map(
      (key) => `duplicate preset labelKey '${key}'`,
    ),
    ...wrongGroup,
    ...presetReferenceProblems(presets, rhythms),
  ];
}

/**
 * Checks what no single entry can show: ids and label keys are unique, a
 * rhythm's label key is in the `rhythm` group and a preset's in the `preset`
 * group, and each preset names a rhythm of the catalogue and a rate inside
 * that rhythm's range.
 *
 * @param rhythms - The validated rhythm entries.
 * @param presets - The validated preset entries.
 * @returns What is wrong, one text per problem; empty when the catalogue is consistent.
 */
export function findCatalogueProblems(
  rhythms: readonly CatalogueRhythm[],
  presets: readonly CataloguePreset[],
): readonly string[] {
  return [...rhythmProblems(rhythms), ...presetProblems(presets, rhythms)];
}
