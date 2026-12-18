import { findBuiltinScenario } from "../builtin/find-scenario.js";
import { compileChecklist } from "../compile-checklist.js";
import { command, happen, mark, selected, shock, start, tick } from "../drive.test-support.js";

import type { Run } from "../drive.test-support.js";
import type { FixtureRun, FixtureStep } from "./fixture-types.test-support.js";

/** A valid `twelveLeadAcquired` action at a time (the content is not looked at by the scenarios). */
function twelveLeadPayload(atMs: number): Readonly<Record<string, unknown>> {
  return {
    reportId: "123e4567-e89b-42d3-a456-426614174000",
    at: atMs,
    windowStartMs: Math.max(0, atMs - 10_000),
    ageYears: 60,
    ageDefaulted: false,
    sex: "male",
    sexDefaulted: false,
  };
}

function playStep(run: Run, step: FixtureStep): Run {
  switch (step.kind) {
    case "tick":
      return tick(run, step.atMs, step.vitals ?? {});
    case "shock":
      return shock(run, step.energyJ, step.atMs, step.synchronized ?? false);
    case "mark":
      return mark(run, step.task, step.atMs);
    case "sync":
      return happen(run, "syncChanged", { on: step.on, at: step.atMs }, step.atMs, "device");
    case "twelveLead":
      return happen(run, "twelveLeadAcquired", twelveLeadPayload(step.atMs), step.atMs, "device");
    case "command":
      return command(run, step.command, step.atMs);
    default: {
      const unexpected: never = step;
      return unexpected;
    }
  }
}

/**
 * Plays a fixture run through `step`: the scenario is selected and started at 0 ms, then every
 * step of the run is given to the engine in order.
 *
 * @param fixture - The recorded run.
 * @returns The run after the last step.
 */
export function playFixture(fixture: FixtureRun): Run {
  const definition = findBuiltinScenario(fixture.scenarioId);
  if (definition === undefined) {
    throw new Error(`the built-in scenario ${fixture.scenarioId} does not exist`);
  }
  const begun = start(selected({ definition, checklist: compileChecklist(definition) }));
  return fixture.steps.reduce(playStep, begun);
}

/**
 * The ids of the phases a run entered, in order.
 *
 * @param run - A played run.
 * @returns The phase ids.
 */
export function phasePathOf(run: Run): readonly string[] {
  return run.produced.flatMap((entry) =>
    entry.type === "scenarioPhaseEntered" ? [entry.payload.toPhaseId] : [],
  );
}
