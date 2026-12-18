import { MAX_PROGRESS_TEXT_LENGTH, resolveLocalizedText } from "@openresus/protocol";
import type {
  Checklist,
  ScenarioProgress,
  TaskProgress,
  TextLocale,
  TransitionProgress,
} from "@openresus/protocol";
import type { CriterionEvaluation } from "@openresus/timeline";

import { holds } from "./conditions.js";
import { currentPhase } from "./current-phase.js";
import { taskLabel, waitingText } from "./reasons.js";
import { scenarioMsAt } from "./step-result.js";
import { truncateText } from "./truncate.js";

import type { ConditionContext } from "./conditions.js";
import type { EngineState } from "./engine-types.js";
import type {
  ScenarioDefinition,
  ScenarioPhase,
  ScenarioTask,
  ScenarioTransition,
  TransitionOf,
} from "./schema.js";

/** What the view reads of the run besides the state. */
interface ViewContext {
  readonly definition: ScenarioDefinition;
  readonly state: EngineState;
  readonly locale: TextLocale;
  readonly simulationMs: number;
  /** The evaluations of the criteria of the compiled checklist, by task id. */
  readonly evaluations: ReadonlyMap<string, CriterionEvaluation>;
}

function evaluationsOf(
  checklist: Checklist,
  evaluations: readonly CriterionEvaluation[],
): ReadonlyMap<string, CriterionEvaluation> {
  const known = new Set(checklist.items.map((item) => item.id));
  return new Map(
    evaluations
      .filter((evaluation) => known.has(evaluation.criterionId))
      .map((evaluation) => [evaluation.criterionId, evaluation]),
  );
}

function isMet(context: ViewContext, taskId: string): boolean {
  return context.evaluations.get(taskId)?.state === "met";
}

function taskProgress(context: ViewContext, task: ScenarioTask): TaskProgress {
  const evaluation = context.evaluations.get(task.id);
  return {
    id: task.id,
    label: resolveLocalizedText(task.label, context.locale),
    ...(task.note === undefined ? {} : { note: resolveLocalizedText(task.note, context.locale) }),
    state: evaluation?.state ?? "notDone",
    late: evaluation?.late ?? false,
    auto: task.auto !== undefined,
    atMs: evaluation?.atMs ?? null,
  };
}

/** The tasks a `task` transition still waits for, in words; `undefined` when it waits for none. */
function blockedBy(
  context: ViewContext,
  transition: TransitionOf<"task">,
  phase: ScenarioPhase,
): string | undefined {
  const { tasks, needs } = transition.condition;
  const named = tasks === "all" ? phase.tasks.map((task) => task.id) : tasks;
  const open = [...named, ...(needs ?? [])].filter((id) => !isMet(context, id));
  if (open.length === 0) {
    return undefined;
  }
  const labels = open.map((id) => taskLabel(context.definition, id, context.locale)).join(", ");
  return truncateText(`${waitingText(context.locale)}: ${labels}`, MAX_PROGRESS_TEXT_LENGTH);
}

/** The countdown and the progress of a `time` transition. */
interface TimeProgress {
  readonly countdownMs: number;
  readonly progress: number;
}

function timeProgress(context: ViewContext, afterMs: number): TimeProgress {
  const { state, simulationMs } = context;
  const elapsedMs =
    state.status === "selected" ? 0 : Math.max(0, simulationMs - state.phaseEnteredAtMs);
  return {
    countdownMs: Math.max(0, Math.floor(afterMs - elapsedMs)),
    progress: afterMs === 0 ? 1 : Math.min(1, elapsedMs / afterMs),
  };
}

function transitionProgress(
  context: ViewContext,
  conditions: ConditionContext,
  phase: ScenarioPhase,
  transition: ScenarioTransition,
  index: number,
): TransitionProgress {
  const { state, locale } = context;
  const isHolding = state.status === "running" && holds(transition, index, conditions);
  const waiting =
    transition.source === "task" && !isHolding ? blockedBy(context, transition, phase) : undefined;
  return {
    index,
    toPhaseId: transition.to,
    toTitle: phaseTitle(context, transition.to),
    source: transition.source,
    label: resolveLocalizedText(transition.label, locale),
    deterioration: transition.deterioration ?? false,
    holds: isHolding,
    ...(waiting === undefined ? {} : { blockedBy: waiting }),
    ...(transition.source === "time" ? timeProgress(context, transition.condition.afterMs) : {}),
    suppressed: state.suppressed.includes(index),
    proposed: state.pending?.transitionIndex === index || state.proposal?.transitionIndex === index,
  };
}

function relativeMs(state: EngineState, timeMs: number): number {
  return Math.max(0, Math.floor(timeMs - (state.startedAtMs ?? 0)));
}

function currentProgress(context: ViewContext): ScenarioProgress["current"] {
  const { definition, state, simulationMs, locale } = context;
  const phase = currentPhase(definition, state);
  const conditions: ConditionContext = {
    definition,
    state,
    nowMs: simulationMs,
    metTasks: new Set([...context.evaluations.keys()].filter((id) => isMet(context, id))),
    item: undefined,
  };
  return {
    id: phase.id,
    title: resolveLocalizedText(phase.title, locale),
    description: resolveLocalizedText(phase.description, locale),
    enteredMs: relativeMs(state, state.phaseEnteredAtMs),
    inPhaseMs:
      state.status === "selected"
        ? 0
        : Math.max(0, Math.floor(simulationMs - state.phaseEnteredAtMs)),
    isEnd: phase.transitions.length === 0,
    deterioration: phase.deterioration ?? false,
    tasks: phase.tasks.map((task) => taskProgress(context, task)),
    transitions: phase.transitions.map((transition, index) =>
      transitionProgress(context, conditions, phase, transition, index),
    ),
  };
}

function phaseTitle(context: ViewContext, phaseId: string): string {
  const phase = context.definition.phases.find((candidate) => candidate.id === phaseId);
  return phase === undefined ? phaseId : resolveLocalizedText(phase.title, context.locale);
}

/** The title of the phase a transition of the current phase leads to. */
function targetTitle(context: ViewContext, transitionIndex: number): string {
  const { definition, state } = context;
  const transition = currentPhase(definition, state).transitions.at(transitionIndex);
  return transition === undefined ? "" : phaseTitle(context, transition.to);
}

function phasesProgress(context: ViewContext): ScenarioProgress["phases"] {
  const { definition, state, locale } = context;
  return definition.phases.map((phase, index) => ({
    id: phase.id,
    title: resolveLocalizedText(phase.title, locale),
    index,
    state: index < state.phaseIndex ? "past" : index === state.phaseIndex ? "current" : "future",
    deterioration: phase.deterioration ?? false,
    taskCount: phase.tasks.length,
    metCount: phase.tasks.filter((task) => isMet(context, task.id)).length,
  }));
}

function summaryOf(context: ViewContext): ScenarioProgress["summary"] {
  const { definition } = context;
  const tasks = [
    ...definition.phases.flatMap((phase) => phase.tasks),
    ...definition.extraTasks.flatMap((group) => group.tasks),
  ];
  return {
    met: tasks.filter((task) => isMet(context, task.id)).length,
    total: tasks.length,
    late: tasks.filter((task) => context.evaluations.get(task.id)?.late === true).length,
  };
}

/**
 * The view model of a scenario for the panel, a pure function of the scenario, the
 * state, the evaluation of the compiled checklist and the time: the phases with their counts, the
 * current phase with its tasks and transitions (what holds, what a task transition still waits
 * for, the countdown of a time transition, what is suppressed or proposed), the pending
 * transition with the time left, the proposal, the extra tasks and the totals. The texts are in
 * the given language (English where a text has no version in it). The server sends it; the panel renders it
 * without the definition.
 *
 * @param definition - The scenario.
 * @param checklist - The checklist it compiles to.
 * @param state - The state.
 * @param evaluations - The evaluation of the checklist now.
 * @param simulationMs - The time now, on the base of the state.
 * @param locale - The language of the texts.
 * @returns The view model.
 */
export function progress(
  definition: ScenarioDefinition,
  checklist: Checklist,
  state: EngineState,
  evaluations: readonly CriterionEvaluation[],
  simulationMs: number,
  locale: TextLocale,
): ScenarioProgress {
  const context: ViewContext = {
    definition,
    state,
    locale,
    simulationMs,
    evaluations: evaluationsOf(checklist, evaluations),
  };
  const current = currentProgress(context);
  const { pending, proposal } = state;
  return {
    scenarioId: definition.id,
    title: resolveLocalizedText(definition.title, locale),
    clockName: resolveLocalizedText(definition.clock, locale),
    scenarioMs: scenarioMsAt(state, simulationMs),
    status: state.status,
    mode: state.mode,
    overridden: state.overridden,
    phases: phasesProgress(context),
    current,
    pending:
      pending === null
        ? null
        : {
            transitionIndex: pending.transitionIndex,
            toTitle: targetTitle(context, pending.transitionIndex),
            reason: resolveLocalizedText(pending.reason, locale),
            remainingMs: Math.max(0, Math.floor(pending.dueAtMs - simulationMs)),
          },
    proposal:
      proposal === null
        ? null
        : {
            transitionIndex: proposal.transitionIndex,
            toTitle: targetTitle(context, proposal.transitionIndex),
            reason: resolveLocalizedText(proposal.reason, locale),
          },
    extraCategories: definition.extraTasks.map((group) => ({
      id: group.id,
      title: resolveLocalizedText(group.title, locale),
      tasks: group.tasks.map((task) => taskProgress(context, task)),
    })),
    summary: summaryOf(context),
    endText:
      state.status === "ended" && state.endCause === "finished"
        ? current.deterioration
          ? "branchEnd"
          : "finished"
        : null,
  };
}
