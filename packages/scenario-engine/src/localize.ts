import { resolveLocalizedText } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import type {
  AutoMatcher,
  ScenarioCategory,
  ScenarioDefinition,
  ScenarioExtraTasks,
  ScenarioPhase,
  ScenarioTask,
  ScenarioTransition,
} from "./schema.js";

/** A task with its texts in one language. */
export interface LocalizedTask {
  readonly id: string;
  readonly label: string;
  readonly auto: AutoMatcher | undefined;
  readonly note: string | undefined;
  readonly deadlineMs: number | undefined;
}

/** A transition with its label in one language. */
export interface LocalizedTransition {
  readonly to: string;
  readonly label: string;
  readonly source: ScenarioTransition["source"];
  readonly deterioration: boolean;
}

/** A phase with its texts in one language. */
export interface LocalizedPhase {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly deterioration: boolean;
  readonly rhythmId: string;
  readonly tasks: readonly LocalizedTask[];
  readonly transitions: readonly LocalizedTransition[];
}

/** A group of extra tasks with its texts in one language. */
export interface LocalizedExtraTasks {
  readonly id: string;
  readonly title: string;
  readonly tasks: readonly LocalizedTask[];
}

/** A scenario with every localized text resolved to one language. */
export interface LocalizedScenario {
  readonly id: string;
  readonly version: number;
  readonly title: string;
  readonly summary: string;
  readonly briefing: string;
  readonly category: ScenarioCategory;
  readonly patientGroup: ScenarioDefinition["patientGroup"];
  readonly patient: LocalizedPatient;
  readonly clock: string;
  readonly transitionMode: ScenarioDefinition["transitionMode"];
  readonly estimatedMinutes: number;
  readonly keyTasks: readonly string[];
  readonly phases: readonly LocalizedPhase[];
  readonly extraTasks: readonly LocalizedExtraTasks[];
}

/** The patient of a scenario with the history in one language. */
export interface LocalizedPatient {
  readonly sex: ScenarioDefinition["patient"]["sex"];
  readonly ageYears: number;
  readonly weightKg: number;
  readonly history: string | undefined;
}

function localizeTask(task: ScenarioTask, locale: TextLocale): LocalizedTask {
  return {
    id: task.id,
    label: resolveLocalizedText(task.label, locale),
    auto: task.auto,
    note: task.note === undefined ? undefined : resolveLocalizedText(task.note, locale),
    deadlineMs: task.deadlineMs,
  };
}

function localizePhase(phase: ScenarioPhase, locale: TextLocale): LocalizedPhase {
  return {
    id: phase.id,
    title: resolveLocalizedText(phase.title, locale),
    description: resolveLocalizedText(phase.description, locale),
    deterioration: phase.deterioration ?? false,
    rhythmId: phase.patient.rhythmId,
    tasks: phase.tasks.map((task) => localizeTask(task, locale)),
    transitions: phase.transitions.map((transition) => ({
      to: transition.to,
      label: resolveLocalizedText(transition.label, locale),
      source: transition.source,
      deterioration: transition.deterioration ?? false,
    })),
  };
}

function localizeGroup(group: ScenarioExtraTasks, locale: TextLocale): LocalizedExtraTasks {
  return {
    id: group.id,
    title: resolveLocalizedText(group.title, locale),
    tasks: group.tasks.map((task) => localizeTask(task, locale)),
  };
}

/**
 * Resolves every localized text of a scenario to one language; English where a text has no
 * version in it. The server uses it for `scenario:progress` and the list of scenarios.
 *
 * @param definition - A validated scenario.
 * @param locale - The language.
 * @returns The scenario with plain texts; the structure the engine needs stays (ids, sources,
 *   matchers, times).
 */
export function localizeScenario(
  definition: ScenarioDefinition,
  locale: TextLocale,
): LocalizedScenario {
  return {
    id: definition.id,
    version: definition.version,
    title: resolveLocalizedText(definition.title, locale),
    summary: resolveLocalizedText(definition.summary, locale),
    briefing: resolveLocalizedText(definition.briefing, locale),
    category: definition.category,
    patientGroup: definition.patientGroup,
    patient: {
      sex: definition.patient.sex,
      ageYears: definition.patient.ageYears,
      weightKg: definition.patient.weightKg,
      history:
        definition.patient.history === undefined
          ? undefined
          : resolveLocalizedText(definition.patient.history, locale),
    },
    clock: resolveLocalizedText(definition.clock, locale),
    transitionMode: definition.transitionMode,
    estimatedMinutes: definition.estimatedMinutes,
    keyTasks: [...definition.keyTasks],
    phases: definition.phases.map((phase) => localizePhase(phase, locale)),
    extraTasks: definition.extraTasks.map((group) => localizeGroup(group, locale)),
  };
}
