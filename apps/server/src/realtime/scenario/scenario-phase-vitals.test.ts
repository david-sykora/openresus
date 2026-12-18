import { afterEach, describe, expect, it } from "vitest";

import type { Hemodynamics, PartialNumericVitals } from "@openresus/protocol";
import { BUILTIN_SCENARIOS } from "@openresus/scenario-engine";

import { send } from "../run-record-fixtures.test-support.js";
import { advance, beginScenario, lastSnapshot } from "./scenario-room.test-support.js";

import type { GatewayHarness } from "../fixtures.test-support.js";

const OPEN: GatewayHarness[] = [];

afterEach(async () => {
  for (const harness of OPEN.splice(0)) {
    await harness.close();
  }
});

/** A phase of a built-in scenario that sets both explicit vitals and a hemodynamic state. */
interface PhaseWithBoth {
  readonly scenarioId: string;
  readonly phaseId: string;
  readonly vitals: PartialNumericVitals;
  readonly hemodynamics: Hemodynamics;
}

/** Every phase of the built-in set that sets `vitals` and `hemodynamics` together. */
const PHASES_WITH_BOTH: readonly PhaseWithBoth[] = BUILTIN_SCENARIOS.flatMap((scenario) =>
  scenario.phases.flatMap((phase) => {
    const { vitals, hemodynamics } = phase.patient;
    return vitals === undefined || Object.keys(vitals).length === 0 || hemodynamics === undefined
      ? []
      : [{ scenarioId: scenario.id, phaseId: phase.id, vitals, hemodynamics }];
  }),
);

describe("SC-OQ-39 explicit vitals of a phase win over the preset of its hemodynamic state", () => {
  it("SC-OQ-39 the built-in set has phases that set both, so the guard below runs", () => {
    expect(PHASES_WITH_BOTH.length).toBeGreaterThan(0);
  });

  it.each(
    PHASES_WITH_BOTH.map((phase) => [`${phase.scenarioId} ${phase.phaseId}`, phase] as const),
  )(
    "SC-OQ-39 %s shows the authored vitals and keeps the hemodynamic state",
    async (_label, phase) => {
      const room = await beginScenario(OPEN, phase.scenarioId);
      expect(await send(room, { type: "goToPhase", phaseId: phase.phaseId })).toEqual({
        ok: true,
      });
      advance(room, 1000);

      const snapshot = await lastSnapshot(room);
      expect(snapshot.vitals).toMatchObject(phase.vitals);
      expect(snapshot.hemodynamics).toBe(phase.hemodynamics);
    },
  );
});
