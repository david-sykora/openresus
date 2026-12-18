import { ChecklistSchema } from "@openresus/protocol";
import type { Checklist, ChecklistMatcher, LocalizedText } from "@openresus/protocol";

import type {
  AutoMatcher,
  MatcherOf,
  ScenarioDefinition,
  ScenarioPhase,
  ScenarioTask,
} from "./schema.js";

/** The prefix of the id of a checklist compiled from a scenario. */
const CHECKLIST_ID_PREFIX = "scenario";

/**
 * The id of the checklist a scenario compiles to: `scenario:<id>:v<version>`.
 *
 * @param definition - The scenario.
 * @returns The checklist id.
 */
export function checklistIdOf(definition: ScenarioDefinition): string {
  return `${CHECKLIST_ID_PREFIX}:${definition.id}:v${String(definition.version)}`;
}

/**
 * The lower bound of the energy of a shock matcher in joules: `minEnergyJ`, or
 * `round(minEnergyJPerKg × weightKg)`.
 *
 * @param matcher - A matcher of the type `defibrillate`.
 * @param weightKg - The weight of the patient.
 * @returns The bound, or `undefined` when the matcher names no energy.
 */
function energyBoundJ(matcher: MatcherOf<"defibrillate">, weightKg: number): number | undefined {
  if (matcher.minEnergyJ !== undefined) {
    return matcher.minEnergyJ;
  }
  return matcher.minEnergyJPerKg === undefined
    ? undefined
    : Math.round(matcher.minEnergyJPerKg * weightKg);
}

/**
 * Translates the matcher of a task into the matcher of the checklist (SC-05): a shock keeps its
 * `synchronized` flag and gets a `payloadAtLeast` energy; Sync, 12-lead and analysis are their
 * action entries; the capture of pacing is the entry `pacingCaptureChanged` with `captured`.
 *
 * @param matcher - The matcher of the scenario.
 * @param weightKg - The weight of the patient for a per-kilogram bound.
 * @returns The matcher of the checklist.
 */
export function toChecklistMatcher(matcher: AutoMatcher, weightKg: number): ChecklistMatcher {
  switch (matcher.type) {
    case "defibrillate": {
      const bound = energyBoundJ(matcher, weightKg);
      return {
        entryType: "defibrillate",
        ...(matcher.synchronized === undefined
          ? {}
          : { payloadEquals: { synchronized: matcher.synchronized } }),
        ...(bound === undefined ? {} : { payloadAtLeast: { energyJ: bound } }),
      };
    }
    case "syncChanged":
      return { entryType: "syncChanged", payloadEquals: { on: matcher.on } };
    case "pacingCaptured":
      return { entryType: "pacingCaptureChanged", payloadEquals: { captured: true } };
    case "twelveLeadAcquired":
      return { entryType: "twelveLeadAcquired" };
    case "analysisStarted":
      return { entryType: "analysisStarted" };
    default: {
      const unexpected: never = matcher;
      return unexpected;
    }
  }
}

interface ItemSource {
  readonly categoryId: string;
  /** The phase the deadline of the task counts from; `undefined` for an extra task. */
  readonly phaseId: string | undefined;
  readonly task: ScenarioTask;
}

function itemOf(source: ItemSource, weightKg: number): Readonly<Record<string, unknown>> {
  const { categoryId, phaseId, task } = source;
  return {
    id: task.id,
    category: categoryId,
    label: task.label,
    ...(task.auto === undefined ? {} : { matcher: toChecklistMatcher(task.auto, weightKg) }),
    ...(task.deadlineMs === undefined || phaseId === undefined
      ? {}
      : { deadline: { kind: "withinMs", ms: task.deadlineMs, from: "phaseEntry", phaseId } }),
  };
}

function phaseItems(
  phase: ScenarioPhase,
  weightKg: number,
): readonly Readonly<Record<string, unknown>>[] {
  return phase.tasks.map((task) =>
    itemOf({ categoryId: phase.id, phaseId: phase.id, task }, weightKg),
  );
}

/**
 * Compiles a scenario into the checklist of the run record (SC-05). The categories are the
 * phases in order and then the groups of extra tasks; the items are the tasks of the phases and
 * then the extra tasks. A per-kilogram energy bound is multiplied by the weight of the patient,
 * and a deadline counts from the entry of the phase of its task. The checklist is the one the
 * evaluation (`evaluateChecklist`), the marks and the debriefing already use.
 *
 * @param definition - A validated scenario.
 * @returns The checklist `scenario:<id>:v<version>`.
 */
export function compileChecklist(definition: ScenarioDefinition): Checklist {
  const { weightKg } = definition.patient;
  const title: LocalizedText = definition.title;
  return ChecklistSchema.parse({
    id: checklistIdOf(definition),
    version: definition.version,
    title,
    categories: [
      ...definition.phases.map((phase) => ({ id: phase.id, label: phase.title })),
      ...definition.extraTasks.map((group) => ({ id: group.id, label: group.title })),
    ],
    items: [
      ...definition.phases.flatMap((phase) => phaseItems(phase, weightKg)),
      ...definition.extraTasks.flatMap((group) =>
        group.tasks.map((task) =>
          itemOf({ categoryId: group.id, phaseId: undefined, task }, weightKg),
        ),
      ),
    ],
  });
}
