import { z } from "zod";

import { PhaseIdSchema, ScenarioIdSchema } from "./catalogue-ids.js";
import { TransitionIndexSchema, TransitionModeSchema } from "./scenario-model.js";

/** Fields of the `selectScenario` command. */
export const SelectScenarioPayloadSchema = z.strictObject({
  /** The built-in scenario to use, or `null` for the manual mode (no scenario); only in the phase `preparation`. */
  scenarioId: ScenarioIdSchema.nullable(),
});

/** Fields of the `fireTransition` command. */
export const FireTransitionPayloadSchema = z.strictObject({
  /** Index of a listed transition of the current phase; it fires at once and replaces a pending or proposed one. */
  transitionIndex: TransitionIndexSchema,
});

/** Fields of the `goToPhase` command. */
export const GoToPhasePayloadSchema = z.strictObject({
  /** Any phase of the scenario, also an earlier one; the panel asks for a confirmation first. */
  phaseId: PhaseIdSchema,
});

/** Fields of the `setTransitionMode` command. */
export const SetTransitionModePayloadSchema = z.strictObject({
  /** The new mode of the running scenario. */
  mode: TransitionModeSchema,
});

/** Fields of the `selectScenario` command. */
export type SelectScenarioPayload = z.infer<typeof SelectScenarioPayloadSchema>;

/** Fields of the `fireTransition` command. */
export type FireTransitionPayload = z.infer<typeof FireTransitionPayloadSchema>;

/** Fields of the `goToPhase` command. */
export type GoToPhasePayload = z.infer<typeof GoToPhasePayloadSchema>;

/** Fields of the `setTransitionMode` command. */
export type SetTransitionModePayload = z.infer<typeof SetTransitionModePayloadSchema>;
