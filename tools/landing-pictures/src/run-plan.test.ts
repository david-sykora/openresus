import { describe, expect, it } from "vitest";

import { findBuiltinScenario } from "@openresus/scenario-engine";

import {
  MAX_ADRENALINE_GAP_MS,
  MIN_ADRENALINE_GAP_MS,
  MIN_SHOCK_GAP_MS,
  planViolations,
  proposalViolations,
  MAX_PHASE_AGE_BEFORE_SHOCK_MS,
  phaseAgeViolations,
} from "./plan-rules.test-support.js";
import { PICTURE_MOMENTS, RUN_PLAN, at, drugDoses, drugTimes, timesOf } from "./run-plan.js";
import { proposalsOpenAt, simulatePlan } from "./scenario-model.test-support.js";
import { RUN_SCENARIO_ID } from "./scenes.js";

import type { PlannedAction, PlannedStep } from "./run-plan.js";

/** The plan with the first step that has `kind` replaced by `step`. */
function replaced(kind: PlannedAction["kind"], step: PlannedStep): readonly PlannedStep[] {
  const index = RUN_PLAN.findIndex((candidate) => candidate.action.kind === kind);
  return RUN_PLAN.map((candidate, position) => (position === index ? step : candidate));
}

/** The plan with a step added and the steps put in order. */
function withStep(step: PlannedStep): readonly PlannedStep[] {
  return [...RUN_PLAN, step].sort((a, b) => a.atMs - b.atMs);
}

describe("the run plan of the landing pictures", () => {
  it("has the target times: start 0:00, CPR 0:10, shocks 1:05, 3:05, 5:05, 7:05 and 9:05, adrenaline 5:25 and 9:25, amiodarone 5:30 and 9:30, ROSC at 11:00 with CPR off", () => {
    expect(timesOf(RUN_PLAN, "startRun")).toEqual([at(0, 0)]);
    expect(timesOf(RUN_PLAN, "cprOn")).toEqual([at(0, 10)]);
    expect(timesOf(RUN_PLAN, "shock")).toEqual([at(1, 5), at(3, 5), at(5, 5), at(7, 5), at(9, 5)]);
    expect(drugTimes(RUN_PLAN, "adrenaline")).toEqual([at(5, 25), at(9, 25)]);
    expect(drugTimes(RUN_PLAN, "amiodarone")).toEqual([at(5, 30), at(9, 30)]);
    expect(drugDoses(RUN_PLAN, "amiodarone").map((dose) => dose.doseText)).toEqual([
      "300 mg",
      "150 mg",
    ]);
    // ROSC is found at the rhythm check, with CPR stopped for it.
    expect(timesOf(RUN_PLAN, "rhythmCheck")).toEqual([at(10, 56)]);
    expect(timesOf(RUN_PLAN, "rosc")).toEqual([at(11, 0)]);
    // CPR stops for the pulse check just before ROSC is recorded: it is off at 11:00.
    expect(timesOf(RUN_PLAN, "cprOff")).toEqual([at(10, 58)]);
  });

  it("gives the tasks after ROSC up to about 15:00 and ends the run after them", () => {
    const last = RUN_PLAN.at(-1);
    expect(last?.action.kind).toBe("endRun");
    expect(last?.atMs).toBeGreaterThanOrEqual(at(15, 0));
    expect(last?.atMs).toBeLessThanOrEqual(at(15, 30));
    expect(
      timesOf(RUN_PLAN, "task").filter((time) => time > at(11, 0)).length,
    ).toBeGreaterThanOrEqual(5);
  });

  it("runs in the ask mode from the second after the start, so the fourth shock does not end the fibrillation by itself", () => {
    expect(timesOf(RUN_PLAN, "askMode")).toEqual([at(0, 1)]);
    // The proposals of the first three shocks are confirmed, the one of the fourth is replaced by the refractory phase, the one of the fifth is rejected.
    expect(timesOf(RUN_PLAN, "confirmTransition").filter((time) => time < at(11, 0))).toEqual([
      at(1, 20),
      at(3, 20),
      at(5, 12),
    ]);
    expect(timesOf(RUN_PLAN, "rejectTransition")).toEqual([at(9, 9)]);
    expect(timesOf(RUN_PLAN, "fireTransition")).toEqual([at(7, 12), at(11, 2)]);
  });

  it("follows the scenario file: no command without a target and every task of an entered phase done", () => {
    const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
    expect(scenario).toBeDefined();
    if (scenario !== undefined) {
      expect(simulatePlan(RUN_PLAN, scenario, 3_600_000).violations).toEqual([]);
    }
  });

  it("no proposal of the scenario stands at the panel moment or at the debriefing, the time transition included", () => {
    expect(proposalViolations(RUN_PLAN, PICTURE_MOMENTS)).toEqual([]);
    const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
    if (scenario === undefined) {
      throw new Error("The scenario is missing.");
    }
    const { entries, intervals } = simulatePlan(RUN_PLAN, scenario, 3_600_000);
    // The proposals the plan opens: the five shocks and the two task transitions.
    expect(intervals.map((interval) => [interval.source, interval.fromMs, interval.toMs])).toEqual([
      ["monitor", at(1, 5), at(1, 20)],
      ["monitor", at(3, 5), at(3, 20)],
      ["monitor", at(5, 5), at(5, 12)],
      ["monitor", at(7, 5), at(7, 12)],
      ["monitor", at(9, 5), at(9, 9)],
      ["task", at(13, 10), at(13, 20)],
      ["task", at(14, 40), at(14, 50)],
    ]);
    expect(entries.map((entry) => entry.phaseId)).toEqual([
      "vf-first-cycle",
      "vf-second-cycle",
      "vf-after-second-shock",
      "vf-after-third-shock",
      "refractory-vf",
      "rosc",
      "post-rosc",
      "handover",
    ]);
  });

  it("a proposal of the third shock that is not confirmed stands at the panel moment", () => {
    const standing = RUN_PLAN.filter((step) => step.atMs !== at(5, 12));
    expect(proposalViolations(standing, PICTURE_MOMENTS).join("\n")).toMatch(
      /\(monitor, transition 0 of vf-after-second-shock\) stands at 340000 ms/u,
    );
  });

  it("the proposal of the time transition is found when a picture is taken after it opened", () => {
    // Without the fourth shock and the refractory phase the five minutes without a shock run out at 10:12.
    const late = RUN_PLAN.filter((step) => step.atMs < at(7, 0));
    const moments = { panelMs: at(10, 12), debriefingMs: at(10, 12) };
    expect(proposalViolations(late, moments).join("\n")).toMatch(
      /\(time, transition 1 of vf-after-third-shock\) stands at 612000 ms/u,
    );
    expect(proposalViolations(late, { panelMs: at(10, 11), debriefingMs: at(10, 11) })).toEqual([]);
  });

  it("a command with nothing to act on is found: a reject before the shock, a confirm without a proposal", () => {
    const early = RUN_PLAN.map((step) =>
      step.atMs === at(9, 9) ? { atMs: at(8, 50), action: step.action } : step,
    ).sort((a, b) => a.atMs - b.atMs);
    expect(planViolations(early).join("\n")).toMatch(
      /rejectTransition at 530000 ms: no proposal is open/u,
    );
    const confirm = withStep({ atMs: at(6, 0), action: { kind: "confirmTransition" } });
    expect(planViolations(confirm).join("\n")).toMatch(
      /confirmTransition at 360000 ms: no proposal is open/u,
    );
  });

  it("the phase of the panel moment is entered at most 10 s before the last shock on the screen, so its countdown agrees with the shock", () => {
    expect(MAX_PHASE_AGE_BEFORE_SHOCK_MS).toBe(10_000);
    expect(phaseAgeViolations(RUN_PLAN, PICTURE_MOMENTS)).toEqual([]);
    // The third shock opens the phase, and the plan confirms it a few seconds after the shock.
    const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
    if (scenario === undefined) {
      throw new Error("The scenario is missing.");
    }
    const entry = simulatePlan(RUN_PLAN, scenario, 3_600_000).entries.find(
      (candidate) => candidate.phaseId === "vf-after-third-shock",
    );
    expect(entry?.atMs).toBe(at(5, 12));
  });

  it("a phase that is a whole cycle older than the last shock of the picture is found, as without the confirmation of the third shock", () => {
    // The phase of the second shock entered at `enteredMs` and still the current one at the panel moment.
    const stale = (enteredMs: number): readonly PlannedStep[] =>
      RUN_PLAN.filter((step) => step.atMs !== at(5, 12))
        .map((step) => (step.atMs === at(3, 20) ? { atMs: enteredMs, action: step.action } : step))
        .sort((a, b) => a.atMs - b.atMs);
    expect(phaseAgeViolations(stale(at(3, 20)), PICTURE_MOMENTS).join("\n")).toMatch(
      /the phase vf-after-second-shock of the panel moment is entered at 200000 ms, 105000 ms before the shock at 305000 ms/u,
    );
    // 10 s before the shock is the limit: 4:55 passes, 4:54 and earlier are found.
    expect(phaseAgeViolations(stale(at(4, 55)), PICTURE_MOMENTS)).toEqual([]);
    expect(phaseAgeViolations(stale(at(4, 54)), PICTURE_MOMENTS)).toHaveLength(1);
  });

  it("a transition that the phase does not have cannot be fired", () => {
    const wrong = RUN_PLAN.map((step) =>
      step.action.kind === "fireTransition"
        ? { atMs: step.atMs, action: { kind: "fireTransition", transitionIndex: 9 } as const }
        : step,
    );
    expect(planViolations(wrong).join("\n")).toMatch(
      /fireTransition 9 at 432000 ms: the phase has no such transition/u,
    );
  });

  it("a task of an entered phase that nobody ticks is found: the analysis and the second shock were left out before", () => {
    const without = RUN_PLAN.filter(
      (step) =>
        step.action.kind !== "task" ||
        (step.action.taskId !== "analyse-rhythm" && step.action.taskId !== "second-shock"),
    );
    const found = planViolations(without).join("\n");
    expect(found).toMatch(/the task analyse-rhythm of the phase vf-first-cycle is not done/u);
    expect(found).toMatch(/the task second-shock of the phase vf-second-cycle is not done/u);
  });

  it("the plan breaks no clinical rule", () => {
    expect(planViolations(RUN_PLAN)).toEqual([]);
  });

  it("times never go back: a step before the one in front of it is found", () => {
    const broken = replaced("cprOn", { atMs: at(0, 0), action: { kind: "cprOn" } });
    expect(planViolations(broken).join("\n")).toMatch(/not after the step before it/u);
  });

  it("shocks are at least 110 s apart: 110 s is allowed, 109 s is found", () => {
    expect(MIN_SHOCK_GAP_MS).toBe(110_000);
    const secondShockAt = (atMs: number): readonly PlannedStep[] =>
      RUN_PLAN.map((step, index) =>
        index === RUN_PLAN.findIndex((candidate) => candidate.atMs === at(3, 5))
          ? { atMs, action: step.action }
          : step,
      );
    expect(planViolations(secondShockAt(at(1, 5) + 110_000)).join("\n")).not.toMatch(
      /less than 110 s/u,
    );
    expect(planViolations(secondShockAt(at(1, 5) + 109_000)).join("\n")).toMatch(
      /the shock at 174000 ms is less than 110 s/u,
    );
  });

  it("no adrenaline or amiodarone before the third shock", () => {
    const early = withStep({
      atMs: at(4, 0),
      action: { kind: "drug", drug: "adrenaline", doseText: "1 mg" },
    });
    expect(planViolations(early).join("\n")).toMatch(/not after the third shock/u);
    const amiodarone = withStep({
      atMs: at(2, 0),
      action: { kind: "drug", drug: "amiodarone", doseText: "300 mg" },
    });
    expect(planViolations(amiodarone).join("\n")).toMatch(/not after the third shock/u);
  });

  it("adrenaline doses are 180 to 300 s apart: both limits pass, one second less or more is found", () => {
    expect([MIN_ADRENALINE_GAP_MS, MAX_ADRENALINE_GAP_MS]).toEqual([180_000, 300_000]);
    const doseAt = (gapMs: number): readonly PlannedStep[] =>
      RUN_PLAN.map((step) =>
        step.action.kind === "drug" && step.action.drug === "adrenaline" && step.atMs > at(6, 0)
          ? { atMs: at(5, 25) + gapMs, action: step.action }
          : step,
      ).sort((a, b) => a.atMs - b.atMs);
    expect(planViolations(doseAt(180_000))).toEqual([]);
    expect(planViolations(doseAt(300_000))).toEqual([]);
    expect(planViolations(doseAt(179_000)).join("\n")).toMatch(/179000 ms after the dose/u);
    expect(planViolations(doseAt(301_000)).join("\n")).toMatch(/301000 ms after the dose/u);
  });

  it("amiodarone 300 mg after the third shock and 150 mg after the fifth, no other dose: each break is found", () => {
    const third = withStep({
      atMs: at(8, 0),
      action: { kind: "drug", drug: "amiodarone", doseText: "150 mg" },
    });
    expect(planViolations(third).join("\n")).toMatch(/3 doses of amiodarone, 2 are wanted/u);
    const none = RUN_PLAN.filter(
      (step) => step.action.kind !== "drug" || step.action.drug !== "amiodarone",
    );
    expect(planViolations(none).join("\n")).toMatch(/0 doses of amiodarone, 2 are wanted/u);
    const early = RUN_PLAN.map((step) =>
      step.action.kind === "drug" && step.action.drug === "amiodarone" && step.atMs > at(9, 0)
        ? { atMs: at(8, 59), action: step.action }
        : step,
    ).sort((a, b) => a.atMs - b.atMs);
    expect(planViolations(early).join("\n")).toMatch(
      /amiodarone 150 mg at 539000 ms is not after shock 5/u,
    );
    const wrongDose = RUN_PLAN.map((step) =>
      step.action.kind === "drug" && step.action.drug === "amiodarone" && step.atMs > at(9, 0)
        ? {
            atMs: step.atMs,
            action: { kind: "drug", drug: "amiodarone", doseText: "300 mg" } as const,
          }
        : step,
    );
    expect(planViolations(wrongDose).join("\n")).toMatch(
      /dose 2 of amiodarone is 300 mg, 150 mg is wanted/u,
    );
    const beforeThird = RUN_PLAN.map((step) =>
      step.action.kind === "drug" && step.action.drug === "amiodarone" && step.atMs < at(6, 0)
        ? { atMs: at(4, 30), action: step.action }
        : step,
    ).sort((a, b) => a.atMs - b.atMs);
    expect(planViolations(beforeThird).join("\n")).toMatch(
      /amiodarone 300 mg at 270000 ms is not after shock 3/u,
    );
  });

  it("no proposal of ROSC stands after the fourth and the fifth shock: the refractory phase replaces the first, the reject suppresses the second", () => {
    const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
    if (scenario === undefined) {
      throw new Error("The scenario is missing.");
    }
    const { intervals } = simulatePlan(RUN_PLAN, scenario, 3_600_000);
    expect(proposalsOpenAt(intervals, at(7, 8))).toHaveLength(1);
    expect(proposalsOpenAt(intervals, at(7, 12))).toEqual([]);
    expect(proposalsOpenAt(intervals, at(9, 8))).toHaveLength(1);
    expect(proposalsOpenAt(intervals, at(9, 10))).toEqual([]);
    expect(proposalsOpenAt(intervals, at(11, 0))).toEqual([]);
  });

  it("no CPR and no drug after ROSC: either is found", () => {
    const cpr = withStep({ atMs: at(12, 0), action: { kind: "cprOn" } });
    expect(planViolations(cpr).join("\n")).toMatch(/CPR starts at 720000 ms, after ROSC/u);
    const drug = withStep({
      atMs: at(12, 0),
      action: { kind: "drug", drug: "adrenaline", doseText: "1 mg" },
    });
    expect(planViolations(drug).join("\n")).toMatch(/a drug is given at 720000 ms, after ROSC/u);
  });

  it("CPR ends with ROSC at the latest, and the plan has a ROSC", () => {
    const running = RUN_PLAN.filter((step) => step.action.kind !== "cprOff");
    expect(planViolations(running).join("\n")).toMatch(/CPR is still running at ROSC/u);
    // CPR started again between the stop and ROSC: the last step about CPR before ROSC runs it.
    const again = withStep({ atMs: at(10, 59), action: { kind: "cprOn" } });
    expect(planViolations(again).join("\n")).toMatch(/CPR is still running at ROSC/u);
    const noRosc = RUN_PLAN.filter((step) => step.action.kind !== "rosc");
    expect(planViolations(noRosc).join("\n")).toMatch(/no ROSC/u);
  });

  it("leaves the monitor room around every shock: 7 s before and 3.5 s after", () => {
    const inside = withStep({
      atMs: at(1, 5) - 6_000,
      action: { kind: "task", taskId: "start-cpr" },
    });
    expect(planViolations(inside).join("\n")).toMatch(/is inside the shock at 65000 ms/u);
    const after = withStep({
      atMs: at(1, 5) + 3_000,
      action: { kind: "task", taskId: "start-cpr" },
    });
    expect(planViolations(after).join("\n")).toMatch(/is inside the shock/u);
    const clear = withStep({
      atMs: at(1, 5) + 3_500,
      action: { kind: "task", taskId: "start-cpr" },
    });
    expect(planViolations(clear)).toEqual([]);
  });

  it("the panel pictures are taken after the first adrenaline and the amiodarone and before the second adrenaline; the debriefing after the end", () => {
    const [firstAdrenaline, secondAdrenaline] = drugTimes(RUN_PLAN, "adrenaline");
    expect(PICTURE_MOMENTS.panelMs).toBeGreaterThan(
      drugTimes(RUN_PLAN, "amiodarone")[0] ?? Infinity,
    );
    expect(PICTURE_MOMENTS.panelMs).toBeGreaterThan(firstAdrenaline ?? Infinity);
    expect(PICTURE_MOMENTS.panelMs).toBeLessThan(secondAdrenaline ?? 0);
    expect(PICTURE_MOMENTS.panelMs - (firstAdrenaline ?? 0)).toBeLessThanOrEqual(30_000);
    expect(PICTURE_MOMENTS.debriefingMs).toBeGreaterThan(RUN_PLAN.at(-1)?.atMs ?? Infinity);
  });
});
