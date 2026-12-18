import type { PresetId, RhythmId } from "@openresus/protocol";

import { PhysiologyError } from "../physiology-error.js";
import { findCatalogueProblems } from "./catalogue-problems.js";
import { describeIssues } from "./describe-issues.js";
import { PresetDefinitionSchema } from "./preset-definition.js";
import { PRESET_DATA } from "./presets.generated.js";
import { RhythmDefinitionSchema } from "./rhythm-definition.js";
import { RHYTHM_DATA } from "./rhythms.generated.js";

import type { PatientCatalogue } from "../catalogue.js";
import type { CataloguePreset, PresetDefinitionInput } from "./preset-definition.js";
import type { CatalogueRhythm, RhythmDefinitionInput } from "./rhythm-definition.js";

/** The data a catalogue is built from. */
export interface CatalogueSource {
  /** Rhythm entries. */
  readonly rhythms: readonly RhythmDefinitionInput[];
  /** Preset entries. */
  readonly presets: readonly PresetDefinitionInput[];
}

/** The rhythm and preset catalogue: the patient model's lookup plus the full lists. */
export interface RhythmCatalogue extends PatientCatalogue {
  /** Every rhythm, in catalogue order. */
  readonly rhythms: readonly CatalogueRhythm[];
  /** Every preset, in catalogue order. */
  readonly presets: readonly CataloguePreset[];
  /** Finds a rhythm by its key. */
  rhythm(id: RhythmId): CatalogueRhythm | undefined;
  /** Finds a preset by its key. */
  preset(id: PresetId): CataloguePreset | undefined;
}

/** The data generated from `packages/physiology/data` by `tools/data-codegen`. */
const GENERATED_SOURCE: CatalogueSource = { rhythms: RHYTHM_DATA, presets: PRESET_DATA };

/** The entries that passed their schemas and the problems of those that did not. */
interface ParsedEntries {
  readonly rhythms: readonly CatalogueRhythm[];
  readonly presets: readonly CataloguePreset[];
  readonly problems: readonly string[];
}

function parseEntries(source: CatalogueSource): ParsedEntries {
  const problems: string[] = [];
  const rhythms: CatalogueRhythm[] = [];
  for (const entry of source.rhythms) {
    const result = RhythmDefinitionSchema.safeParse(entry);
    if (result.success) {
      rhythms.push(result.data);
    } else {
      problems.push(...describeIssues(result.error).map((line) => `rhythm ${entry.id}: ${line}`));
    }
  }
  const presets: CataloguePreset[] = [];
  for (const entry of source.presets) {
    const result = PresetDefinitionSchema.safeParse(entry);
    if (result.success) {
      presets.push(result.data);
    } else {
      problems.push(...describeIssues(result.error).map((line) => `preset ${entry.id}: ${line}`));
    }
  }
  return { rhythms, presets, problems };
}

/**
 * Builds the patient catalogue (the `PatientCatalogue` with the full
 * lists) from the generated data. Every entry is validated again, so a
 * hand-edited generated file cannot give the model an invalid rhythm.
 *
 * @param source - The data to build from; the generated catalogue when absent.
 * @returns The catalogue.
 * @throws {PhysiologyError} `INVALID_CATALOGUE` when an entry violates its schema
 *   or the entries contradict each other (duplicate ids, a preset naming an
 *   unknown rhythm).
 */
export function createPatientCatalogue(
  source: CatalogueSource = GENERATED_SOURCE,
): RhythmCatalogue {
  const { rhythms, presets, problems } = parseEntries(source);
  const allProblems = [...problems, ...findCatalogueProblems(rhythms, presets)];
  if (allProblems.length > 0) {
    throw new PhysiologyError("INVALID_CATALOGUE", allProblems.join("; "));
  }
  const rhythmsById = new Map(rhythms.map((rhythm) => [rhythm.id, rhythm]));
  const presetsById = new Map(presets.map((preset) => [preset.id, preset]));
  return {
    rhythms,
    presets,
    rhythm: (id) => rhythmsById.get(id),
    preset: (id) => presetsById.get(id),
  };
}
