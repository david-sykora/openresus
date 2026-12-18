import { z } from "zod";

import { ChecklistIdSchema, PhaseIdSchema, ScenarioIdSchema } from "./catalogue-ids.js";
import { LocalizedTextSchema } from "./localized-text.js";
import {
  PhaseEntryCauseSchema,
  ScenarioEndCauseSchema,
  ScenarioMsSchema,
  ScenarioPatientCommandSchema,
  TransitionDismissCauseSchema,
  TransitionIndexSchema,
  TransitionModeSchema,
  TransitionSourceSchema,
} from "./scenario-model.js";

/**
 * Payload of the server-written `scenarioSelected` entry: the scenario of the session and the id
 * of the checklist it compiles to. Never accepted from a client.
 */
export const ScenarioSelectedPayloadSchema = z.strictObject({
  scenarioId: ScenarioIdSchema,
  checklistId: ChecklistIdSchema,
  /** The title of the scenario in every language, so the run log needs no definition. */
  title: LocalizedTextSchema.optional(),
  /** Scenario time of the entry. */
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the server-written `scenarioPhaseEntered` entry: the scenario moved from one phase to another. */
export const ScenarioPhaseEnteredPayloadSchema = z.strictObject({
  /** The phase that was left; `null` for the first phase. */
  fromPhaseId: PhaseIdSchema.nullable(),
  toPhaseId: PhaseIdSchema,
  /** The title of the phase that was entered. */
  toTitle: LocalizedTextSchema.optional(),
  cause: PhaseEntryCauseSchema,
  scenarioMs: ScenarioMsSchema,
});

/**
 * Payload of the server-written `scenarioTransitionProposed` entry: a transition holds and is
 * pending (mode `auto`) or proposed (mode `ask`).
 */
export const ScenarioTransitionProposedPayloadSchema = z.strictObject({
  /** Index of the transition in the list of the current phase. */
  transitionIndex: TransitionIndexSchema,
  /** The title of the phase the transition leads to. */
  toTitle: LocalizedTextSchema.optional(),
  source: TransitionSourceSchema,
  /** Why it holds, built in every language when the entry is written. */
  reason: LocalizedTextSchema,
  mode: TransitionModeSchema,
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the server-written `scenarioTransitionDismissed` entry: a pending or proposed transition was dropped. */
export const ScenarioTransitionDismissedPayloadSchema = z.strictObject({
  transitionIndex: TransitionIndexSchema,
  /** The title of the phase the dropped transition led to. */
  toTitle: LocalizedTextSchema.optional(),
  cause: TransitionDismissCauseSchema,
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the server-written `scenarioModeChanged` entry: the instructor changed the transition mode. */
export const ScenarioModeChangedPayloadSchema = z.strictObject({
  mode: TransitionModeSchema,
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the server-written `scenarioPatientOverridden` entry: the instructor changed the patient by hand in a phase. */
export const ScenarioPatientOverriddenPayloadSchema = z.strictObject({
  /** The command that changed the patient. */
  command: ScenarioPatientCommandSchema,
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the server-written `scenarioPatientReapplied` entry: the patient values of the phase were applied again. */
export const ScenarioPatientReappliedPayloadSchema = z.strictObject({
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the server-written `scenarioEnded` entry: the scenario ended. */
export const ScenarioEndedPayloadSchema = z.strictObject({
  cause: ScenarioEndCauseSchema,
  scenarioMs: ScenarioMsSchema,
});

/** Payload of the entry `scenarioSelected`. */
export type ScenarioSelectedPayload = z.infer<typeof ScenarioSelectedPayloadSchema>;

/** Payload of the entry `scenarioPhaseEntered`. */
export type ScenarioPhaseEnteredPayload = z.infer<typeof ScenarioPhaseEnteredPayloadSchema>;

/** Payload of the entry `scenarioTransitionProposed`. */
export type ScenarioTransitionProposedPayload = z.infer<
  typeof ScenarioTransitionProposedPayloadSchema
>;

/** Payload of the entry `scenarioTransitionDismissed`. */
export type ScenarioTransitionDismissedPayload = z.infer<
  typeof ScenarioTransitionDismissedPayloadSchema
>;

/** Payload of the entry `scenarioModeChanged`. */
export type ScenarioModeChangedPayload = z.infer<typeof ScenarioModeChangedPayloadSchema>;

/** Payload of the entry `scenarioPatientOverridden`. */
export type ScenarioPatientOverriddenPayload = z.infer<
  typeof ScenarioPatientOverriddenPayloadSchema
>;

/** Payload of the entry `scenarioPatientReapplied`. */
export type ScenarioPatientReappliedPayload = z.infer<typeof ScenarioPatientReappliedPayloadSchema>;

/** Payload of the entry `scenarioEnded`. */
export type ScenarioEndedPayload = z.infer<typeof ScenarioEndedPayloadSchema>;
