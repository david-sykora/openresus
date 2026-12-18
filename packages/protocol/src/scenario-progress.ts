import { z } from "zod";

import { CriterionIdSchema, PhaseIdSchema, ScenarioIdSchema } from "./catalogue-ids.js";
import {
  MAX_PHASE_TRANSITIONS,
  MAX_SCENARIO_PHASES,
  MAX_TRANSITION_REASON_LENGTH,
  ScenarioMsSchema,
  ScenarioStatusSchema,
  TransitionIndexSchema,
  TransitionModeSchema,
  TransitionSourceSchema,
} from "./scenario-model.js";

/** Longest text of the progress view (title, label, note), in characters. */
export const MAX_PROGRESS_TEXT_LENGTH = 400;

/** Most tasks the view lists for one phase or one extra category. */
export const MAX_PROGRESS_TASKS = 8;

/** Most extra categories of a scenario. */
export const MAX_EXTRA_CATEGORIES = 4;

const ProgressTextSchema = z.string().min(1).max(MAX_PROGRESS_TEXT_LENGTH);

/** Where a phase of the list stands. */
export const PhaseStateSchema = z.enum(["past", "current", "future"]);

/** The state of a task in the view: `notDone`, `met` or `notMet`, as the evaluation of the checklist gives it. */
export const TaskStateSchema = z.enum(["notDone", "met", "notMet"]);

/** One phase in the list of phases. */
export const PhaseProgressSchema = z.strictObject({
  id: PhaseIdSchema,
  title: ProgressTextSchema,
  /** Position in the scenario, 0-based. */
  index: z.int().nonnegative(),
  state: PhaseStateSchema,
  /** `true` for a branch of deterioration. */
  deterioration: z.boolean(),
  taskCount: z.int().nonnegative(),
  metCount: z.int().nonnegative(),
});

/** One task with its evaluation. */
export const TaskProgressSchema = z.strictObject({
  id: CriterionIdSchema,
  label: ProgressTextSchema,
  /** The yellow text under the label, when the scenario has one. */
  note: ProgressTextSchema.optional(),
  state: TaskStateSchema,
  /** `true` when the task was met after its deadline. */
  late: z.boolean(),
  /** `true` when the task is ticked by itself from a device action. */
  auto: z.boolean(),
  /** Scenario-independent session time the task was met or missed at; `null` when not done. */
  atMs: z.int().nonnegative().nullable(),
});

/** One transition listed in the current phase. */
export const TransitionProgressSchema = z.strictObject({
  index: TransitionIndexSchema,
  toPhaseId: PhaseIdSchema,
  toTitle: ProgressTextSchema,
  source: TransitionSourceSchema,
  label: ProgressTextSchema,
  deterioration: z.boolean(),
  /** Whether the condition holds now. */
  holds: z.boolean(),
  /** For a `task` transition, the tasks it still waits for. */
  blockedBy: ProgressTextSchema.optional(),
  /** For a `time` transition, the time left in milliseconds. */
  countdownMs: z.int().nonnegative().optional(),
  /** For a `time` transition, the progress from 0 to 1. */
  progress: z.number().min(0).max(1).optional(),
  /** The instructor cancelled or rejected it; it stays so until the phase is left. */
  suppressed: z.boolean(),
  /** It is the pending or the proposed transition. */
  proposed: z.boolean(),
});

/** The current phase with its tasks and transitions. */
export const CurrentPhaseProgressSchema = z.strictObject({
  id: PhaseIdSchema,
  title: ProgressTextSchema,
  description: ProgressTextSchema,
  /** Scenario time the phase was entered at. */
  enteredMs: ScenarioMsSchema,
  /** Scenario time spent in the phase. */
  inPhaseMs: ScenarioMsSchema,
  /** The phase has no transition: the scenario ends here. */
  isEnd: z.boolean(),
  deterioration: z.boolean(),
  tasks: z.array(TaskProgressSchema).max(MAX_PROGRESS_TASKS),
  transitions: z.array(TransitionProgressSchema).max(MAX_PHASE_TRANSITIONS),
});

/** A transition that fires by itself after the hold (mode `auto`). */
export const PendingProgressSchema = z.strictObject({
  transitionIndex: TransitionIndexSchema,
  toTitle: ProgressTextSchema,
  reason: z.string().min(1).max(MAX_TRANSITION_REASON_LENGTH),
  /** Milliseconds until it fires. */
  remainingMs: z.int().nonnegative(),
});

/** A transition that waits for a confirmation (mode `ask`). */
export const ProposalProgressSchema = z.strictObject({
  transitionIndex: TransitionIndexSchema,
  toTitle: ProgressTextSchema,
  reason: z.string().min(1).max(MAX_TRANSITION_REASON_LENGTH),
});

/** A group of extra tasks ("Komunikace"). */
export const ExtraCategoryProgressSchema = z.strictObject({
  id: z.string().min(1).max(64),
  title: ProgressTextSchema,
  tasks: z.array(TaskProgressSchema).max(MAX_PROGRESS_TASKS),
});

/** The counts of the tasks of the whole scenario. */
export const ProgressSummarySchema = z.strictObject({
  met: z.int().nonnegative(),
  total: z.int().nonnegative(),
  late: z.int().nonnegative(),
});

/**
 * The view model of a running scenario, sent as `scenario:progress` to the
 * instructors. The texts are already in the language of the receiving instructor (English
 * where a text has no version in it), so the panel renders it without the definition. `endText` names the closing text of
 * the card: `finished` (green end), `branchEnd` (red end of a deterioration branch) or `null`.
 */
export const ScenarioProgressSchema = z.strictObject({
  scenarioId: ScenarioIdSchema,
  title: ProgressTextSchema,
  /** Name of the scenario clock ("od kolapsu"). */
  clockName: ProgressTextSchema,
  /** Scenario time now. */
  scenarioMs: ScenarioMsSchema,
  status: ScenarioStatusSchema,
  mode: TransitionModeSchema,
  /** The patient was changed by hand in this phase. */
  overridden: z.boolean(),
  phases: z.array(PhaseProgressSchema).min(1).max(MAX_SCENARIO_PHASES),
  current: CurrentPhaseProgressSchema,
  pending: PendingProgressSchema.nullable(),
  proposal: ProposalProgressSchema.nullable(),
  extraCategories: z.array(ExtraCategoryProgressSchema).max(MAX_EXTRA_CATEGORIES),
  summary: ProgressSummarySchema,
  endText: z.enum(["finished", "branchEnd"]).nullable(),
});

/** The view model of a running scenario. */
export type ScenarioProgress = z.infer<typeof ScenarioProgressSchema>;

/** One phase in the list of phases of the view. */
export type PhaseProgress = z.infer<typeof PhaseProgressSchema>;

/** One task with its evaluation. */
export type TaskProgress = z.infer<typeof TaskProgressSchema>;

/** One transition listed in the current phase. */
export type TransitionProgress = z.infer<typeof TransitionProgressSchema>;
