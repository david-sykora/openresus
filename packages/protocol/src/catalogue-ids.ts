import { z } from "zod";

/** Longest accepted catalogue key, in characters. */
export const MAX_CATALOGUE_KEY_LENGTH = 64;

// Literal pattern (no RegExp constructor). Words joined by single hyphens are
// completed by the refinement below; a nested quantifier would be an unsafe regex.
const KEBAB_CASE_CHARACTERS_PATTERN = /^[a-z][a-z0-9-]*$/u;

/**
 * Shape shared by every catalogue key: kebab-case ASCII (`sinus-rhythm`),
 * starting with a letter, lower case words joined by single hyphens, at most
 * {@link MAX_CATALOGUE_KEY_LENGTH} characters. Whether the key exists in a
 * catalogue is checked by the server, not here.
 */
const KebabCaseKeySchema = z
  .string()
  .max(MAX_CATALOGUE_KEY_LENGTH)
  .regex(KEBAB_CASE_CHARACTERS_PATTERN)
  .refine((key) => !key.endsWith("-") && !key.includes("--"), {
    message: "hyphens must separate words",
  });

/**
 * Key of a rhythm in the rhythm catalogue. Only the shape is validated here;
 * the server checks the key against the catalogue.
 */
export const RhythmIdSchema = KebabCaseKeySchema.brand<"RhythmId">();

/**
 * Key of a waveform generator (see the waveform engine). Only the shape is
 * validated here; generator-specific validation lives in `waveforms`.
 */
export const GeneratorIdSchema = KebabCaseKeySchema.brand<"GeneratorId">();

/** Key of a patient preset (a named combination of rhythm, vitals and flags). */
export const PresetIdSchema = KebabCaseKeySchema.brand<"PresetId">();

/** Key of a scenario. */
export const ScenarioIdSchema = KebabCaseKeySchema.brand<"ScenarioId">();

/** Key of a phase of a scenario (`vf-first-cycle`); unique within its scenario. */
export const PhaseIdSchema = KebabCaseKeySchema.brand<"PhaseId">();

/** Key of a device setup profile. */
export const SetupProfileIdSchema = KebabCaseKeySchema.brand<"SetupProfileId">();

/**
 * Key of an item of the event catalogue (`adrenaline`, `ems-called`): what an
 * instructor records with `recordEvent`. Only the shape is validated here; the
 * server checks the key against the catalogue.
 */
export const CatalogueItemIdSchema = KebabCaseKeySchema.brand<"CatalogueItemId">();

/** Key of an event catalogue (`builtin`). */
export const EventCatalogueIdSchema = KebabCaseKeySchema.brand<"EventCatalogueId">();

// Literal pattern (no RegExp constructor): the id of a checklist compiled from a scenario,
// `scenario:<scenario id>:v<version>`; the scenario id between the colons is checked as a key.
const SCENARIO_CHECKLIST_ID_PATTERN = /^scenario:([a-z][a-z0-9-]*):v[1-9][0-9]{0,5}$/u;

/** Longest accepted checklist key, in characters (`scenario:` + 64 + `:v` + 6 digits, rounded up). */
export const MAX_CHECKLIST_KEY_LENGTH = 96;

function isChecklistKey(key: string): boolean {
  const scenarioKey = SCENARIO_CHECKLIST_ID_PATTERN.exec(key)?.[1];
  return scenarioKey !== undefined && KebabCaseKeySchema.safeParse(scenarioKey).success;
}

/** Key of an evaluation checklist: the id of a checklist compiled from a scenario (`scenario:als-adult:v1`). */
export const ChecklistIdSchema = z
  .string()
  .max(MAX_CHECKLIST_KEY_LENGTH)
  .refine(isChecklistKey, { message: "not a checklist key" })
  .brand<"ChecklistId">();

/** Key of a criterion of a checklist (`head-tilt`); unique within its checklist. */
export const CriterionIdSchema = KebabCaseKeySchema.brand<"CriterionId">();

/** Key of a category of a checklist (a phase or an extra group of the scenario); unique within its checklist. */
export const ChecklistCategoryIdSchema = KebabCaseKeySchema.brand<"ChecklistCategoryId">();

/** Branded rhythm key. */
export type RhythmId = z.infer<typeof RhythmIdSchema>;

/** Branded waveform generator key. */
export type GeneratorId = z.infer<typeof GeneratorIdSchema>;

/** Branded preset key. */
export type PresetId = z.infer<typeof PresetIdSchema>;

/** Branded scenario key. */
export type ScenarioId = z.infer<typeof ScenarioIdSchema>;

/** Branded scenario phase key. */
export type PhaseId = z.infer<typeof PhaseIdSchema>;

/** Branded device setup profile key. */
export type SetupProfileId = z.infer<typeof SetupProfileIdSchema>;

/** Branded event catalogue item key. */
export type CatalogueItemId = z.infer<typeof CatalogueItemIdSchema>;

/** Branded event catalogue key. */
export type EventCatalogueId = z.infer<typeof EventCatalogueIdSchema>;

/** Branded checklist key. */
export type ChecklistId = z.infer<typeof ChecklistIdSchema>;

/** Branded checklist criterion key. */
export type CriterionId = z.infer<typeof CriterionIdSchema>;

/** Branded checklist category key. */
export type ChecklistCategoryId = z.infer<typeof ChecklistCategoryIdSchema>;
