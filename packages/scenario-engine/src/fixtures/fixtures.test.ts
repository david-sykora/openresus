import { describe, expect, it } from "vitest";

import { BUILTIN_SCENARIOS } from "../builtin/scenarios.generated.js";
import { phasePathOf, playFixture } from "./play-fixture.test-support.js";
import { ACS_STEMI_FIXTURE_RUNS } from "./runs-acs-stemi.test-support.js";
import { ACUTE_DYSPNOEA_FIXTURE_RUNS } from "./runs-acute-dyspnoea.test-support.js";
import { ANAPHYLAXIS_FIXTURE_RUNS } from "./runs-anaphylaxis.test-support.js";
import { ARREST_PREGNANCY_FIXTURE_RUNS } from "./runs-arrest-pregnancy.test-support.js";
import { ARREST_FIXTURE_RUNS } from "./runs-arrest.test-support.js";
import { BRADYCARDIA_PACING_FIXTURE_RUNS } from "./runs-bradycardia-pacing.test-support.js";
import { CHEST_TRAUMA_FIXTURE_RUNS } from "./runs-chest-trauma.test-support.js";
import { CHILD_TRAUMA_FIXTURE_RUNS } from "./runs-child-trauma.test-support.js";
import { DROWNING_FIXTURE_RUNS } from "./runs-drowning.test-support.js";
import { HEAD_INJURY_FIXTURE_RUNS } from "./runs-head-injury.test-support.js";
import { HYPERKALAEMIA_FIXTURE_RUNS } from "./runs-hyperkalaemia.test-support.js";
import { HYPOTHERMIC_ARREST_FIXTURE_RUNS } from "./runs-hypothermic-arrest.test-support.js";
import { MOTORCYCLE_IMPALEMENT_FIXTURE_RUNS } from "./runs-motorcycle-impalement.test-support.js";
import { NEWBORN_LIFE_SUPPORT_FIXTURE_RUNS } from "./runs-newborn-life-support.test-support.js";
import { OTHER_FIXTURE_RUNS } from "./runs-other.test-support.js";
import { POISONING_FIXTURE_RUNS } from "./runs-poisoning.test-support.js";
import { POST_ROSC_CHILD_FIXTURE_RUNS } from "./runs-post-rosc-child.test-support.js";
import { PULMONARY_EMBOLISM_FIXTURE_RUNS } from "./runs-pulmonary-embolism.test-support.js";
import { SEIZURE_HYPOGLYCAEMIA_FIXTURE_RUNS } from "./runs-seizure-hypoglycaemia.test-support.js";
import { SEPSIS_FIXTURE_RUNS } from "./runs-sepsis.test-support.js";
import { SICK_CHILD_ABCDE_FIXTURE_RUNS } from "./runs-sick-child-abcde.test-support.js";
import { STROKE_FIXTURE_RUNS } from "./runs-stroke.test-support.js";
import { TRAUMA_HAEMORRHAGE_FIXTURE_RUNS } from "./runs-trauma-haemorrhage.test-support.js";

import type { FixtureRun } from "./fixture-types.test-support.js";

const FIXTURE_RUNS: readonly FixtureRun[] = [
  ...ARREST_FIXTURE_RUNS,
  ...OTHER_FIXTURE_RUNS,
  ...ACS_STEMI_FIXTURE_RUNS,
  ...ACUTE_DYSPNOEA_FIXTURE_RUNS,
  ...ANAPHYLAXIS_FIXTURE_RUNS,
  ...ARREST_PREGNANCY_FIXTURE_RUNS,
  ...BRADYCARDIA_PACING_FIXTURE_RUNS,
  ...CHEST_TRAUMA_FIXTURE_RUNS,
  ...CHILD_TRAUMA_FIXTURE_RUNS,
  ...DROWNING_FIXTURE_RUNS,
  ...HEAD_INJURY_FIXTURE_RUNS,
  ...HYPERKALAEMIA_FIXTURE_RUNS,
  ...HYPOTHERMIC_ARREST_FIXTURE_RUNS,
  ...MOTORCYCLE_IMPALEMENT_FIXTURE_RUNS,
  ...NEWBORN_LIFE_SUPPORT_FIXTURE_RUNS,
  ...POISONING_FIXTURE_RUNS,
  ...POST_ROSC_CHILD_FIXTURE_RUNS,
  ...PULMONARY_EMBOLISM_FIXTURE_RUNS,
  ...SEIZURE_HYPOGLYCAEMIA_FIXTURE_RUNS,
  ...SEPSIS_FIXTURE_RUNS,
  ...SICK_CHILD_ABCDE_FIXTURE_RUNS,
  ...STROKE_FIXTURE_RUNS,
  ...TRAUMA_HAEMORRHAGE_FIXTURE_RUNS,
];

describe("fixture runs of the built-in scenarios", () => {
  it("every built-in scenario has a good and a struggling run", () => {
    for (const scenario of BUILTIN_SCENARIOS) {
      const names = FIXTURE_RUNS.filter((run) => run.scenarioId === scenario.id).map(
        (run) => run.name,
      );

      expect(names.toSorted()).toEqual(["good team", "struggling team"]);
    }
    expect(FIXTURE_RUNS).toHaveLength(BUILTIN_SCENARIOS.length * 2);
  });

  it.each(FIXTURE_RUNS.map((run) => [`${run.scenarioId} ${run.name}`, run] as const))(
    "%s passes the phases of the recording and ends where it should",
    (_title, fixture) => {
      const played = playFixture(fixture);

      expect(phasePathOf(played)).toEqual(fixture.phasePath);
      expect(played.state).toMatchObject({
        phaseId: fixture.end.phaseId,
        status: fixture.end.status,
        endCause: fixture.end.endCause,
      });
    },
  );

  it("a good team meets more tasks than a struggling team in the same scenario", () => {
    for (const scenario of BUILTIN_SCENARIOS) {
      const metOf = (name: FixtureRun["name"]): number => {
        const fixture = FIXTURE_RUNS.find(
          (run) => run.scenarioId === scenario.id && run.name === name,
        );
        if (fixture === undefined) {
          throw new Error(`no ${name} run for ${scenario.id}`);
        }
        return playFixture(fixture).log.filter((entry) => entry.type === "markCriterion").length;
      };

      expect(metOf("good team")).toBeGreaterThan(metOf("struggling team"));
    }
  });

  it("every phase a run enters applies its rhythm first", () => {
    for (const fixture of FIXTURE_RUNS) {
      const played = playFixture(fixture);

      expect(played.effects.filter((effect) => effect.type === "setRhythm")).toHaveLength(
        phasePathOf(played).length,
      );
    }
  });
});
