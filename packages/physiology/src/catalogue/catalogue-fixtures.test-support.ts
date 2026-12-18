import type { PresetDefinitionInput } from "./preset-definition.js";
import type { RhythmDefinitionInput } from "./rhythm-definition.js";

/**
 * Test fixtures for the catalogue schemas: one valid entry each, with changes
 * on top. They are not exported from the package entry.
 */

/**
 * A valid sinus rhythm entry.
 *
 * @param overrides - Fields to replace.
 * @returns A fresh entry.
 */
export function rhythmInput(overrides: Partial<RhythmDefinitionInput> = {}): RhythmDefinitionInput {
  return {
    id: "sinus",
    labelKey: "physiology.rhythm.sinus",
    category: "perfusing",
    defaultRateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
    defaultAmplitudeMv: 1,
    generator: {
      id: "sinus",
      params: { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: "normal" },
    },
    shockAdvisory: { peakToPeakMv: 1, rateBpm: 80, qrsMs: 90, pulseless: false },
    defaultVitals: { spo2: 98 },
    selectable: true,
    ...overrides,
  };
}

/**
 * A valid preset entry that switches to the sinus rhythm.
 *
 * @param overrides - Fields to replace.
 * @returns A fresh entry.
 */
export function presetInput(overrides: Partial<PresetDefinitionInput> = {}): PresetDefinitionInput {
  return {
    id: "normal",
    labelKey: "physiology.preset.normal",
    rhythmId: "sinus",
    vitals: { hr: 80 },
    ...overrides,
  };
}
