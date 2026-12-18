import { z } from "zod";

/** Most phases a scenario has. */
export const MAX_SCENARIO_PHASES = 20;

/** Most transitions a phase has. */
export const MAX_PHASE_TRANSITIONS = 6;

/** Longest reason of a proposed transition, in characters. */
export const MAX_TRANSITION_REASON_LENGTH = 300;

/**
 * The time a matching transition waits in `auto` mode before it fires, in milliseconds (5 s). The
 * instructor can fire it at once or cancel it during that time.
 */
export const TRANSITION_HOLD_MS = 5_000;

/** How a matching transition proceeds: it fires by itself after a hold (`auto`) or waits for a confirmation (`ask`). */
export const TransitionModeSchema = z.enum(["auto", "ask"]);

/** What makes a transition hold: a device action, the tasks, the patient, the time, or the instructor. */
export const TransitionSourceSchema = z.enum(["monitor", "task", "patient", "time", "instructor"]);

/** Why a phase was entered: `start`, `auto` (the hold ran out), `confirmed`, `forced` (fired by hand) or `jump`. */
export const PhaseEntryCauseSchema = z.enum(["start", "auto", "confirmed", "forced", "jump"]);

/** Why a pending or proposed transition was dropped. */
export const TransitionDismissCauseSchema = z.enum(["cancelled", "rejected", "replaced"]);

/** Why a scenario ended: its last phase was reached (`finished`) or the instructor ended it (`stopped`). */
export const ScenarioEndCauseSchema = z.enum(["finished", "stopped"]);

/** The patient commands of the instructor that mark the patient as changed by hand. */
export const ScenarioPatientCommandSchema = z.enum([
  "setRhythm",
  "setVitals",
  "setHemodynamics",
  "applyPreset",
]);

/** Where a scenario stands: `selected` (not started), `running` or `ended`. */
export const ScenarioStatusSchema = z.enum(["selected", "running", "ended"]);

/**
 * Why the engine refuses a scenario command: there is no scenario (`noScenario`), the scenario is
 * not in the phase the command needs (`wrongPhase`), nothing is pending or proposed (`notPending`),
 * the transition or the phase does not exist (`unknownTransition`, `unknownPhase`), or the scenario
 * has ended (`scenarioEnded`), or the monitor model of the session cannot run the scenario
 * (`unsupportedMonitor`, NT-12).
 */
export const ScenarioRefusalReasonSchema = z.enum([
  "noScenario",
  "wrongPhase",
  "notPending",
  "unknownTransition",
  "unknownPhase",
  "scenarioEnded",
  "unsupportedMonitor",
]);

/** Scenario time in milliseconds: the simulation time of the run, which stands still while the run is paused. */
export const ScenarioMsSchema = z.int().nonnegative();

/** Index of a transition in the list of its phase, 0 to 5. */
export const TransitionIndexSchema = z
  .int()
  .min(0)
  .max(MAX_PHASE_TRANSITIONS - 1);

/** How a matching transition proceeds. */
export type TransitionMode = z.infer<typeof TransitionModeSchema>;

/** What makes a transition hold. */
export type TransitionSource = z.infer<typeof TransitionSourceSchema>;

/** Why a phase was entered. */
export type PhaseEntryCause = z.infer<typeof PhaseEntryCauseSchema>;

/** Why a transition was dropped. */
export type TransitionDismissCause = z.infer<typeof TransitionDismissCauseSchema>;

/** Why a scenario ended. */
export type ScenarioEndCause = z.infer<typeof ScenarioEndCauseSchema>;

/** A patient command of the instructor that marks the patient as changed by hand. */
export type ScenarioPatientCommand = z.infer<typeof ScenarioPatientCommandSchema>;

/** Where a scenario stands. */
export type ScenarioStatus = z.infer<typeof ScenarioStatusSchema>;

/** Why the engine refuses a scenario command. */
export type ScenarioRefusalReason = z.infer<typeof ScenarioRefusalReasonSchema>;
