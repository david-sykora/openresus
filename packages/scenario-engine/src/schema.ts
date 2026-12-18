import { z } from "zod";

import {
  CriterionIdSchema,
  HemodynamicsSchema,
  LocalizedTextSchema,
  MAX_PHASE_TRANSITIONS,
  MAX_RATE_BPM,
  MAX_SCENARIO_PHASES,
  MAX_SHOCK_ENERGY_J,
  MIN_SHOCK_ENERGY_J,
  PacedVitalsSchema,
  PartialNumericVitalsSchema,
  PhaseIdSchema,
  RhythmIdSchema,
  ScenarioIdSchema,
  TransitionModeSchema,
} from "@openresus/protocol";

/** The version of the scenario file format this package reads. */
export const SCENARIO_SCHEMA_VERSION = 1;

/** The categories a scenario belongs to (the filter of the picker). */
export const SCENARIO_CATEGORIES = [
  "arrest",
  "rhythm",
  "postRosc",
  "trauma",
  "child",
  "newborn",
  "breathing",
  "neuro",
] as const;

/** Most tasks a phase has. */
export const MAX_PHASE_TASKS = 8;

/** Most key tasks (debriefing tiles) a scenario has. */
export const MAX_KEY_TASKS = 4;

/** Most groups of extra tasks a scenario has. */
export const MAX_EXTRA_GROUPS = 4;

/** Most tasks in one group of extra tasks. */
export const MAX_EXTRA_GROUP_TASKS = 8;

/** Most tasks a `task` transition names. */
export const MAX_TRANSITION_TASKS = 8;

/** Shortest deadline of a task, in milliseconds (1 s). */
export const MIN_TASK_DEADLINE_MS = 1_000;

/** Longest deadline of a task, in milliseconds (60 min). */
export const MAX_TASK_DEADLINE_MS = 3_600_000;

/** Longest duration of a patient condition or a time transition, in milliseconds (60 min). */
export const MAX_CONDITION_MS = 3_600_000;

/** Highest per-kilogram energy of a shock matcher, in joules per kilogram. */
export const MAX_ENERGY_J_PER_KG = 10;

/** Most findings of a phase (reserved). */
export const MAX_FINDINGS = 12;

/** Longest age of the patient, in years. */
export const MAX_AGE_YEARS = 120;

/** Lowest weight of the patient, in kilograms. */
export const MIN_WEIGHT_KG = 0.5;

/** Highest weight of the patient, in kilograms. */
export const MAX_WEIGHT_KG = 250;

/** Highest version of a scenario (the id of its checklist, `scenario:<id>:v<version>`, has at most 6 digits). */
export const MAX_SCENARIO_VERSION = 999_999;

/** Longest estimated duration of a scenario, in minutes. */
export const MAX_ESTIMATED_MINUTES = 120;

const TaskIdSchema = CriterionIdSchema;

const EnergySchema = z.number().min(MIN_SHOCK_ENERGY_J).max(MAX_SHOCK_ENERGY_J);

/**
 * A device action or server entry a task or a transition waits for (`auto`): a shock with a lower
 * bound of energy in joules (`minEnergyJ`) or in joules per kilogram (`minEnergyJPerKg`, multiplied
 * by the weight of the patient when the scenario is compiled; one of the two at most), a change of
 * Sync, the capture of pacing, an acquired 12-lead record, or the start of a rhythm analysis.
 */
export const AutoMatcherSchema = z.discriminatedUnion("type", [
  z
    .strictObject({
      type: z.literal("defibrillate"),
      minEnergyJ: EnergySchema.optional(),
      minEnergyJPerKg: z.number().positive().max(MAX_ENERGY_J_PER_KG).optional(),
      synchronized: z.boolean().optional(),
    })
    .refine(
      (matcher) => matcher.minEnergyJ === undefined || matcher.minEnergyJPerKg === undefined,
      {
        message: "a shock matcher has one energy field at most",
        path: ["minEnergyJPerKg"],
      },
    ),
  z.strictObject({ type: z.literal("syncChanged"), on: z.boolean() }),
  z.strictObject({ type: z.literal("pacingCaptured") }),
  z.strictObject({ type: z.literal("twelveLeadAcquired") }),
  z.strictObject({ type: z.literal("analysisStarted") }),
]);

/** A task of a phase or of a group of extra tasks; it is an item of the compiled checklist. */
export const TaskSchema = z.strictObject({
  id: TaskIdSchema,
  label: LocalizedTextSchema,
  /** Ticks the task by itself when the action happens. */
  auto: AutoMatcherSchema.optional(),
  /** The yellow text under the label (what the team's action should change in the patient). */
  note: LocalizedTextSchema.optional(),
  /** Time from the entry of the phase, 1 s to 60 min; a task met later is late. */
  deadlineMs: z.int().min(MIN_TASK_DEADLINE_MS).max(MAX_TASK_DEADLINE_MS).optional(),
});

/** A task of a group of extra tasks: like a task of a phase, but with no deadline (there is no phase entry to count from). */
export const ExtraTaskSchema = TaskSchema.omit({ deadlineMs: true });

/** The condition of a transition from the tasks: all tasks of the phase or the listed ones, and tasks needed from any phase. */
export const TaskConditionSchema = z.strictObject({
  tasks: z.union([z.literal("all"), z.array(TaskIdSchema).min(1).max(MAX_TRANSITION_TASKS)]),
  needs: z.array(TaskIdSchema).min(1).max(MAX_TRANSITION_TASKS).optional(),
});

/** The condition of a transition from the patient: a vital beyond a bound (exactly one of `below` and `above`) for a duration. */
export const PatientConditionSchema = z
  .strictObject({
    vital: z.string().min(1).max(32),
    below: z.number().optional(),
    above: z.number().optional(),
    forMs: z.int().min(0).max(MAX_CONDITION_MS),
  })
  .refine((condition) => (condition.below === undefined) !== (condition.above === undefined), {
    message: "a patient condition has exactly one of below and above",
    path: ["below"],
  });

/** The condition of a transition from the time in the phase. */
export const TimeConditionSchema = z.strictObject({
  afterMs: z.int().min(0).max(MAX_CONDITION_MS),
});

const BaseTransitionShape = {
  to: PhaseIdSchema,
  label: LocalizedTextSchema,
  deterioration: z.boolean().optional(),
} as const;

/**
 * A transition to a later phase. `source` and `condition` go together: `monitor` with an
 * {@link AutoMatcherSchema}, `task` with a {@link TaskConditionSchema}, `patient` with a
 * {@link PatientConditionSchema}, `time` with a {@link TimeConditionSchema} and `instructor` with
 * nothing (it only fires when the instructor asks).
 */
export const TransitionSchema = z.discriminatedUnion("source", [
  z.strictObject({
    ...BaseTransitionShape,
    source: z.literal("monitor"),
    condition: AutoMatcherSchema,
  }),
  z.strictObject({
    ...BaseTransitionShape,
    source: z.literal("task"),
    condition: TaskConditionSchema,
  }),
  z.strictObject({
    ...BaseTransitionShape,
    source: z.literal("patient"),
    condition: PatientConditionSchema,
  }),
  z.strictObject({
    ...BaseTransitionShape,
    source: z.literal("time"),
    condition: TimeConditionSchema,
  }),
  z.strictObject({
    ...BaseTransitionShape,
    source: z.literal("instructor"),
    condition: z.strictObject({}).default({}),
  }),
]);

/**
 * The patient of a phase, applied at once on entry: the rhythm, an optional rate, vitals,
 * hemodynamic state and the vitals while pacing captures the heart mechanically (`pacedVitals`,
 * the pacing response of PM-03; they replace the phase's own pressure and SpO2 only while the
 * pacing captures).
 */
export const PhasePatientSchema = z.strictObject({
  rhythmId: RhythmIdSchema,
  rateBpm: z.number().min(0).max(MAX_RATE_BPM).optional(),
  vitals: PartialNumericVitalsSchema.optional(),
  hemodynamics: HemodynamicsSchema.optional(),
  pacedVitals: PacedVitalsSchema.optional(),
});

/**
 * A finding the team could examine. Reserved: it is parsed and validated, but nothing reads
 * it (findings on request in a phase are an idea, docs/ideas.md).
 */
export const FindingSchema = z.strictObject({
  label: LocalizedTextSchema,
  value: LocalizedTextSchema,
});

/** A phase of the story of the patient. */
export const PhaseSchema = z.strictObject({
  id: PhaseIdSchema,
  title: LocalizedTextSchema,
  description: LocalizedTextSchema,
  patient: PhasePatientSchema,
  tasks: z.array(TaskSchema).max(MAX_PHASE_TASKS),
  transitions: z.array(TransitionSchema).max(MAX_PHASE_TRANSITIONS),
  /** A phase of a deteriorating branch (shown red). */
  deterioration: z.boolean().optional(),
  findings: z.array(FindingSchema).max(MAX_FINDINGS).optional(),
});

/** A group of extra tasks outside the phases ("Komunikace"). */
export const ExtraTasksSchema = z.strictObject({
  id: PhaseIdSchema,
  title: LocalizedTextSchema,
  tasks: z.array(ExtraTaskSchema).min(1).max(MAX_EXTRA_GROUP_TASKS),
});

/** The patient of the whole scenario. */
export const ScenarioPatientSchema = z.strictObject({
  sex: z.enum(["male", "female"]),
  /** Age in years; decimals are allowed for infants. */
  ageYears: z.number().min(0).max(MAX_AGE_YEARS),
  weightKg: z.number().min(MIN_WEIGHT_KG).max(MAX_WEIGHT_KG),
  history: LocalizedTextSchema.optional(),
});

/** A scenario file: the story of one patient split into phases. */
export const ScenarioFileSchema = z.strictObject({
  schemaVersion: z.literal(SCENARIO_SCHEMA_VERSION),
  id: ScenarioIdSchema,
  version: z.int().min(1).max(MAX_SCENARIO_VERSION),
  title: LocalizedTextSchema,
  summary: LocalizedTextSchema,
  briefing: LocalizedTextSchema,
  category: z.enum(SCENARIO_CATEGORIES),
  patientGroup: z.enum(["adult", "child", "newborn"]),
  patient: ScenarioPatientSchema,
  /** The name of the scenario clock ("od kolapsu"). */
  clock: LocalizedTextSchema,
  /** How a matching transition proceeds by default. */
  transitionMode: TransitionModeSchema.default("auto"),
  estimatedMinutes: z.int().min(1).max(MAX_ESTIMATED_MINUTES),
  /** Tasks shown as tiles in the debriefing, 0 to 4. */
  keyTasks: z.array(TaskIdSchema).max(MAX_KEY_TASKS),
  phases: z.array(PhaseSchema).min(1).max(MAX_SCENARIO_PHASES),
  extraTasks: z.array(ExtraTasksSchema).max(MAX_EXTRA_GROUPS),
});

/** A shock, Sync, pacing, 12-lead or analysis matcher. */
export type AutoMatcher = z.infer<typeof AutoMatcherSchema>;

/** A task of a scenario. */
export type ScenarioTask = z.infer<typeof TaskSchema>;

/** A transition between two phases. */
export type ScenarioTransition = z.infer<typeof TransitionSchema>;

/** A phase of a scenario. */
export type ScenarioPhase = z.infer<typeof PhaseSchema>;

/** A group of extra tasks. */
export type ScenarioExtraTasks = z.infer<typeof ExtraTasksSchema>;

/** A scenario as the validator returns it (defaults applied, deep-frozen). */
export type ScenarioDefinition = z.infer<typeof ScenarioFileSchema>;

/** A scenario file as an author writes it (before defaults). */
export type ScenarioFileInput = z.input<typeof ScenarioFileSchema>;

/** The category of a scenario. */
export type ScenarioCategory = (typeof SCENARIO_CATEGORIES)[number];

/** Anything with a `type`; used to pick one member of a union by its tag. */
export interface Tagged<TType extends string> {
  readonly type: TType;
}

/** Anything with a `source`; used to pick one transition of a union by its source. */
export interface Sourced<TSource extends string> {
  readonly source: TSource;
}

/** The matcher of one type (`defibrillate`). */
export type MatcherOf<TType extends AutoMatcher["type"]> = Extract<AutoMatcher, Tagged<TType>>;

/** The transition of one source (`task`). */
export type TransitionOf<TSource extends ScenarioTransition["source"]> = Extract<
  ScenarioTransition,
  Sourced<TSource>
>;
