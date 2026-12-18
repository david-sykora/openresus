import type {
  InstructorCommand,
  ScenarioEndCause,
  ScenarioEndedPayload,
  ScenarioModeChangedPayload,
  ScenarioPatientOverriddenPayload,
  ScenarioPatientReappliedPayload,
  ScenarioPhaseEnteredPayload,
  LocalizedText,
  ScenarioRefusalReason,
  ScenarioStatus,
  ScenarioTransitionDismissedPayload,
  ScenarioTransitionProposedPayload,
  TransitionMode,
  TransitionSource,
} from "@openresus/protocol";
import type { CriterionEvaluation, TimelineItem } from "@openresus/timeline";

import type { Tagged } from "./schema.js";

/** A transition that holds and fires by itself at `dueAtMs` (mode `auto`). */
export interface PendingTransition {
  /** Index in the transitions of the current phase. */
  readonly transitionIndex: number;
  /** Scenario time it fires at. */
  readonly dueAtMs: number;
  /** Why it holds, in the words of the proposal entry, in every language. */
  readonly reason: LocalizedText;
  readonly source: TransitionSource;
}

/** A transition that holds and waits for a confirmation (mode `ask`). */
export interface TransitionProposal {
  readonly transitionIndex: number;
  readonly reason: LocalizedText;
  readonly source: TransitionSource;
}

/**
 * The state of a scenario run: readonly and JSON-serialisable, so a server can keep it in
 * memory and rebuild it from the run record. All times are on the time base the caller feeds to
 * the engine (see {@link StartedInput}). The engine keeps no countdown: every timer is a time
 * stamp that is compared with the time of the input.
 */
export interface EngineState {
  readonly scenarioId: string;
  readonly version: number;
  readonly status: ScenarioStatus;
  readonly mode: TransitionMode;
  /** The current phase; the first phase while `selected`. */
  readonly phaseId: string;
  readonly phaseIndex: number;
  /** Time the current phase was entered at. */
  readonly phaseEnteredAtMs: number;
  /** Time the scenario started at; `null` while it is only selected. */
  readonly startedAtMs: number | null;
  readonly pending: PendingTransition | null;
  readonly proposal: TransitionProposal | null;
  /** Indexes of the transitions of the current phase the instructor cancelled or rejected. */
  readonly suppressed: readonly number[];
  /**
   * Since when a vital has been beyond the bound of a `patient` transition of the current phase,
   * by the index of the transition as a text. Not written to the run record, so a replay gives `{}`.
   */
  readonly vitalBreaches: Readonly<Record<string, number>>;
  /** The instructor changed the patient by hand in the current phase. */
  readonly overridden: boolean;
  readonly endCause: ScenarioEndCause | null;
}

/** An entry the engine wants written to the run record; the server adds `seq`, time and source `server`. */
export interface ScenarioEntryOf<TType extends string, TPayload> {
  readonly type: TType;
  readonly payload: TPayload;
}

/** An entry of the engine, by type. */
export type ScenarioEntry =
  | ScenarioEntryOf<"scenarioPhaseEntered", ScenarioPhaseEnteredPayload>
  | ScenarioEntryOf<"scenarioTransitionProposed", ScenarioTransitionProposedPayload>
  | ScenarioEntryOf<"scenarioTransitionDismissed", ScenarioTransitionDismissedPayload>
  | ScenarioEntryOf<"scenarioModeChanged", ScenarioModeChangedPayload>
  | ScenarioEntryOf<"scenarioPatientOverridden", ScenarioPatientOverriddenPayload>
  | ScenarioEntryOf<"scenarioPatientReapplied", ScenarioPatientReappliedPayload>
  | ScenarioEntryOf<"scenarioEnded", ScenarioEndedPayload>;

/** The patient commands the engine asks the server to apply when a phase is entered or re-applied. */
export type ScenarioEffect = Extract<
  InstructorCommand,
  Tagged<"setRhythm" | "setVitals" | "setHemodynamics" | "setPacingResponse">
>;

/** The instructor commands the engine handles (`selectScenario` belongs to the server). */
export type ScenarioCommand = Extract<
  InstructorCommand,
  Tagged<
    | "confirmTransition"
    | "rejectTransition"
    | "fireTransition"
    | "goToPhase"
    | "setTransitionMode"
    | "endScenario"
    | "setPatientFromPhase"
  >
>;

/** The entry of the engine of one type. */
export type EntryOfType<TType extends ScenarioEntry["type"]> = Extract<
  ScenarioEntry,
  Tagged<TType>
>;

/** The command of the engine of one type. */
export type CommandOfType<TType extends ScenarioCommand["type"]> = Extract<
  ScenarioCommand,
  Tagged<TType>
>;

/**
 * The numeric vitals of the snapshot by name (`spo2`, `systolic`); `null` or absent when a vital
 * has no value.
 */
export type TickVitals = Readonly<Record<string, number | null | undefined>>;

/**
 * The scenario starts: the first phase is entered (cause `start`). `simulationMs` is the time of
 * the run on the base the caller keeps for the whole scenario: the simulation time (which stands
 * still while the run is paused), counted from the start of the scenario. A caller that counts from
 * the start passes 0 here, and then the times in the state and the `scenarioMs` of the entries are
 * the same numbers. Any other base works too (the simulation time of the run itself, say), as long as
 * every input uses it and `replay` is told where the start lies on it.
 */
export interface StartedInput {
  readonly type: "started";
  readonly simulationMs: number;
}

/**
 * Time passes and the vitals of the patient are known. The current evaluation of the compiled
 * checklist comes with it (the server passes the one it computed last), so a phase that was just
 * entered looks at its `task` transitions on the next tick.
 */
export interface TickInput {
  readonly type: "tick";
  readonly evaluations: readonly CriterionEvaluation[];
  readonly simulationMs: number;
  readonly vitals: TickVitals;
}

/**
 * A new item of the run: a device action, an instructor command, a mark, or (for a replay) an
 * entry of the engine itself, with the current evaluation of the compiled checklist.
 */
export interface EntryInput {
  readonly type: "entry";
  readonly item: TimelineItem;
  readonly evaluations: readonly CriterionEvaluation[];
  readonly simulationMs: number;
}

/**
 * An instructor command to the scenario, with the current evaluation of the compiled checklist,
 * so a cancel, a rejection, a change of mode or a jump looks at the `task` transitions again.
 */
export interface CommandInput {
  readonly type: "command";
  readonly command: ScenarioCommand;
  readonly evaluations: readonly CriterionEvaluation[];
  readonly simulationMs: number;
}

/** What `step` reads. */
export type EngineInput = StartedInput | TickInput | EntryInput | CommandInput;

/** What `step` returns. */
export interface StepResult {
  readonly state: EngineState;
  /** Patient commands to apply, in order. */
  readonly effects: readonly ScenarioEffect[];
  /** Entries to append to the run record, in order. */
  readonly entries: readonly ScenarioEntry[];
  /** Why a command did not apply; the state is then unchanged. */
  readonly refusal?: ScenarioRefusalReason;
}
