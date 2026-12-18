import { describe, expect, it } from "vitest";

import { phasePathOf, playFixture } from "./play-fixture.test-support.js";

import type { FixtureRun } from "./fixture-types.test-support.js";

function metTasksOf(fixture: FixtureRun): number {
  return playFixture(fixture).log.filter((entry) => entry.type === "markCriterion").length;
}

/**
 * The tests every pair of recorded runs of one scenario passes: the good and the
 * struggling run exist, each passes the phases of its recording and ends where it should, every
 * entered phase applies its rhythm first, and the good team meets more tasks than the struggling
 * one. A scenario's `runs-<id>.test.ts` calls it with the runs of its module; `fixtures.test.ts`
 * checks the whole set.
 *
 * @param scenarioId - The scenario the runs belong to.
 * @param runs - The two recorded runs of the scenario.
 */
export function describeFixtureRuns(scenarioId: string, runs: readonly FixtureRun[]): void {
  describe(`recorded runs of ${scenarioId}`, () => {
    it(`${scenarioId} has a good and a struggling run`, () => {
      expect(runs.map((run) => run.scenarioId)).toEqual(runs.map(() => scenarioId));
      expect(runs.map((run) => run.name).toSorted()).toEqual(["good team", "struggling team"]);
    });

    it.each(runs.map((run) => [run.name, run] as const))(
      `${scenarioId} %s passes the phases of the recording and ends where it should`,
      (_name, fixture) => {
        const played = playFixture(fixture);

        expect(phasePathOf(played)).toEqual(fixture.phasePath);
        expect(played.state).toMatchObject({
          phaseId: fixture.end.phaseId,
          status: fixture.end.status,
          endCause: fixture.end.endCause,
        });
        expect(played.effects.filter((effect) => effect.type === "setRhythm")).toHaveLength(
          fixture.phasePath.length,
        );
      },
    );

    it(`${scenarioId} the good team meets more tasks than the struggling team`, () => {
      const good = runs.find((run) => run.name === "good team");
      const struggling = runs.find((run) => run.name === "struggling team");
      if (good === undefined || struggling === undefined) {
        throw new Error(`${scenarioId} lacks a run`);
      }

      expect(metTasksOf(good)).toBeGreaterThan(metTasksOf(struggling));
    });
  });
}
