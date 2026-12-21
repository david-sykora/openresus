import {
  PresetDefinitionSchema,
  RhythmDefinitionSchema,
  findCatalogueProblems,
} from "@openresus/physiology/catalogue";

import { generateModuleSource } from "./generate.js";
import { findMissingLabelKeys } from "./label-keys.js";
import { loadEntries } from "./load-entries.js";
import { rhythmRowsOf } from "./scenario-format-rhythms.js";

import type { SourceFormatter } from "./generate.js";
import type { RhythmRow } from "./scenario-format-render.js";
import type { SystemAccess } from "./system.js";

/** Folder of the rhythm YAML files. */
export const RHYTHMS_DIR = "packages/physiology/data/rhythms";
/** Folder of the preset YAML files. */
export const PRESETS_DIR = "packages/physiology/data/presets";
/** Folder of the generated modules. */
export const OUTPUT_DIR = "packages/physiology/src/catalogue";
/** Generated module with the rhythms. */
export const RHYTHMS_OUTPUT = `${OUTPUT_DIR}/rhythms.generated.ts`;
/** Generated module with the presets. */
export const PRESETS_OUTPUT = `${OUTPUT_DIR}/presets.generated.ts`;

/** A file the command writes or checks. */
export interface GeneratedFile {
  /** Repository-relative path. */
  readonly path: string;
  /** Content the file must have. */
  readonly source: string;
}

/** The data is valid: these are the generated files. */
export interface PlanReady {
  readonly kind: "ready";
  readonly files: readonly GeneratedFile[];
  readonly rhythmCount: number;
  readonly presetCount: number;
  /** The ids of the rhythms, for the validation of the scenarios. */
  readonly rhythmIds: readonly string[];
  /** The ids of the rhythms with a pulse, for the warnings of the scenarios. */
  readonly perfusingRhythmIds: readonly string[];
  /** The rhythms with their English names, for the page of the scenario format. */
  readonly rhythms: readonly RhythmRow[];
}

/** The data has problems; nothing can be generated. */
export interface PlanProblems {
  readonly kind: "problems";
  readonly problems: readonly string[];
}

/** What to do with the catalogue data. */
export type CataloguePlan = PlanReady | PlanProblems;

/**
 * Reads and validates the rhythm and preset YAML files, checks them against
 * each other and against the message catalogues of every locale, and renders
 * the generated modules. Nothing is written.
 *
 * @param system - File system access.
 * @param format - Formatter for the generated source.
 * @returns The files to write, or the problems found.
 */
export async function planCatalogue(
  system: SystemAccess,
  format: SourceFormatter,
): Promise<CataloguePlan> {
  const rhythms = loadEntries(system, RHYTHMS_DIR, RhythmDefinitionSchema);
  const presets = loadEntries(system, PRESETS_DIR, PresetDefinitionSchema);
  const entryProblems = [...rhythms.problems, ...presets.problems];
  const problems = [
    ...entryProblems,
    // The entries only make sense together when each of them is valid on its own.
    ...(entryProblems.length === 0 ? findCatalogueProblems(rhythms.entries, presets.entries) : []),
    ...findMissingLabelKeys(
      system,
      [...rhythms.entries, ...presets.entries].map((entry) => entry.labelKey),
    ),
  ];
  if (problems.length > 0) {
    return { kind: "problems", problems };
  }
  const [rhythmSource, presetSource] = await Promise.all([
    generateModuleSource(
      {
        dataDirectory: RHYTHMS_DIR,
        constantName: "RHYTHM_DATA",
        typeName: "RhythmDefinitionInput",
        typeModule: "./rhythm-definition.js",
        description: "The rhythm entries of the catalogue, validated by `RhythmDefinitionSchema`.",
      },
      rhythms.entries,
      format,
    ),
    generateModuleSource(
      {
        dataDirectory: PRESETS_DIR,
        constantName: "PRESET_DATA",
        typeName: "PresetDefinitionInput",
        typeModule: "./preset-definition.js",
        description: "The preset entries of the catalogue, validated by `PresetDefinitionSchema`.",
      },
      presets.entries,
      format,
    ),
  ]);
  return {
    kind: "ready",
    files: [
      { path: RHYTHMS_OUTPUT, source: rhythmSource },
      { path: PRESETS_OUTPUT, source: presetSource },
    ],
    rhythmCount: rhythms.entries.length,
    presetCount: presets.entries.length,
    rhythmIds: rhythms.entries.map((rhythm) => rhythm.id),
    perfusingRhythmIds: rhythms.entries
      .filter((rhythm) => rhythm.category === "perfusing")
      .map((rhythm) => rhythm.id),
    rhythms: rhythmRowsOf(system, rhythms.entries),
  };
}
