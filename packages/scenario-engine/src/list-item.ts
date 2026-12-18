import { z } from "zod";

import {
  DEVICE_ACTION_TYPES,
  ScenarioIdSchema,
  TEXT_LOCALES,
  resolveLocalizedText,
} from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import { localizeScenario } from "./localize.js";
import { requiredDeviceActions } from "./required-actions.js";
import { SCENARIO_CATEGORIES } from "./schema.js";
import { summarizeScenario } from "./summarize.js";

import type { ScenarioDefinition } from "./schema.js";

/** The languages of the texts of a scenario, derived from `TEXT_LOCALES`; the query of the scenario routes names one. */
export const ScenarioLocaleSchema = z.enum(TEXT_LOCALES);

/**
 * The query of `GET /api/scenarios` and `GET /api/scenarios/:id`: the language of the texts
 * (English when absent).
 */
export const ScenarioLocaleQuerySchema = z.strictObject({
  locale: ScenarioLocaleSchema.default("en"),
});

/** The patient of a scenario as the picker shows it. */
const ScenarioListPatientSchema = z.strictObject({
  sex: z.enum(["male", "female"]),
  ageYears: z.number(),
  weightKg: z.number(),
  history: z.string().optional(),
});

/**
 * One scenario in the list of `GET /api/scenarios` (SR-07): what the picker shows of a scenario
 * without opening it, with the texts in one language.
 */
export const ScenarioListItemSchema = z.strictObject({
  id: ScenarioIdSchema,
  version: z.int().positive(),
  title: z.string(),
  summary: z.string(),
  category: z.enum(SCENARIO_CATEGORIES),
  patientGroup: z.enum(["adult", "child", "newborn"]),
  patient: ScenarioListPatientSchema,
  estimatedMinutes: z.int().positive(),
  phaseCount: z.int().positive(),
  taskCount: z.int().nonnegative(),
  autoTaskCount: z.int().nonnegative(),
  phaseTitles: z.array(z.string()),
  deteriorationPhaseTitles: z.array(z.string()),
  /** The device actions the monitor has to send for the scenario to run (NT-10), sorted. */
  deviceActions: z.array(z.enum(DEVICE_ACTION_TYPES)),
});

/** The body of `GET /api/scenarios`: the built-in scenarios in file order. */
export const ScenarioListResponseSchema = z.array(ScenarioListItemSchema);

/** One scenario in the list of `GET /api/scenarios`. */
export type ScenarioListItem = z.infer<typeof ScenarioListItemSchema>;

/**
 * The picker entry of a scenario (SR-07).
 *
 * @param definition - A validated scenario.
 * @param locale - The language of the texts; English where a text has no version in it.
 * @returns The list item.
 */
export function listItemOf(definition: ScenarioDefinition, locale: TextLocale): ScenarioListItem {
  const localized = localizeScenario(definition, locale);
  const summary = summarizeScenario(definition);
  const { patient } = localized;
  return {
    id: definition.id,
    version: definition.version,
    title: localized.title,
    summary: localized.summary,
    category: definition.category,
    patientGroup: definition.patientGroup,
    patient: {
      sex: patient.sex,
      ageYears: patient.ageYears,
      weightKg: patient.weightKg,
      ...(patient.history === undefined ? {} : { history: patient.history }),
    },
    estimatedMinutes: summary.estimatedMinutes,
    phaseCount: summary.phaseCount,
    taskCount: summary.taskCount,
    autoTaskCount: summary.autoTaskCount,
    phaseTitles: summary.phaseTitles.map((title) => resolveLocalizedText(title, locale)),
    deteriorationPhaseTitles: definition.phases
      .filter((phase) => phase.deterioration === true)
      .map((phase) => resolveLocalizedText(phase.title, locale)),
    deviceActions: requiredDeviceActions(definition),
  };
}
