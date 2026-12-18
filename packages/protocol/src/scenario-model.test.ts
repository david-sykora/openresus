import { describe, expect, it } from "vitest";

import {
  MAX_PHASE_TRANSITIONS,
  MAX_SCENARIO_PHASES,
  PhaseEntryCauseSchema,
  ScenarioEndCauseSchema,
  ScenarioMsSchema,
  ScenarioPatientCommandSchema,
  ScenarioRefusalReasonSchema,
  ScenarioStatusSchema,
  TRANSITION_HOLD_MS,
  TransitionDismissCauseSchema,
  TransitionIndexSchema,
  TransitionModeSchema,
  TransitionSourceSchema,
} from "./scenario-model.js";

describe("the scenario vocabulary", () => {
  it("the enumerations are the documented ones", () => {
    expect(TransitionModeSchema.options).toEqual(["auto", "ask"]);
    expect(TransitionSourceSchema.options).toEqual([
      "monitor",
      "task",
      "patient",
      "time",
      "instructor",
    ]);
    expect(PhaseEntryCauseSchema.options).toEqual(["start", "auto", "confirmed", "forced", "jump"]);
    expect(TransitionDismissCauseSchema.options).toEqual(["cancelled", "rejected", "replaced"]);
    expect(ScenarioEndCauseSchema.options).toEqual(["finished", "stopped"]);
    expect(ScenarioPatientCommandSchema.options).toEqual([
      "setRhythm",
      "setVitals",
      "setHemodynamics",
      "applyPreset",
    ]);
    expect(ScenarioStatusSchema.options).toEqual(["selected", "running", "ended"]);
  });

  it("NT-12 the refusal reasons are the six of the reason table and unsupportedMonitor", () => {
    expect(ScenarioRefusalReasonSchema.options).toEqual([
      "noScenario",
      "wrongPhase",
      "notPending",
      "unknownTransition",
      "unknownPhase",
      "scenarioEnded",
      "unsupportedMonitor",
    ]);
  });

  it("the hold of an automatic transition is 5 seconds", () => {
    expect(TRANSITION_HOLD_MS).toBe(5_000);
  });

  it("a scenario has at most 20 phases of at most 6 transitions", () => {
    expect(MAX_SCENARIO_PHASES).toBe(20);
    expect(MAX_PHASE_TRANSITIONS).toBe(6);
  });

  it.each([
    [0, true],
    [5, true],
    [6, false],
    [-1, false],
    [0.5, false],
  ])("the transition index %j is accepted: %s", (index, accepted) => {
    expect(TransitionIndexSchema.safeParse(index).success).toBe(accepted);
  });

  it.each([
    [0, true],
    [1_000_000, true],
    [-1, false],
    [1.5, false],
  ])("the scenario time %j is accepted: %s", (ms, accepted) => {
    expect(ScenarioMsSchema.safeParse(ms).success).toBe(accepted);
  });
});
