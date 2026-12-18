import { findBuiltinScenario } from "@openresus/scenario-engine";

import { drugDoses, drugTimes, timesOf } from "./run-plan.js";
import { proposalsOpenAt, simulatePlan } from "./scenario-model.test-support.js";
import { RUN_SCENARIO_ID } from "./scenes.js";

import type { PictureMoments, PlannedStep, RunTimeMs } from "./run-plan.js";

/** Shortest time between two shocks, in milliseconds. */
export const MIN_SHOCK_GAP_MS = 110_000;

/** The two limits of the time between two doses of adrenaline, in milliseconds. */
export const MIN_ADRENALINE_GAP_MS = 180_000;
export const MAX_ADRENALINE_GAP_MS = 300_000;

/**
 * Time the monitor needs before a shock is delivered (charging to 200 J takes 5.8 s, L15-MAN-012) and
 * after it (the discharge and the text `Energy delivered`): no other step of the plan lies in it,
 * because the shock is made on the monitor and takes this time on the clock.
 */
export const SHOCK_BEFORE_MS = 7_000;
export const SHOCK_AFTER_MS = 3_500;

function firstOf(times: readonly RunTimeMs[]): RunTimeMs | undefined {
  return times.at(0);
}

function timesNeverGoBack(plan: readonly PlannedStep[]): readonly string[] {
  return plan.flatMap((step, index) => {
    const previous = plan[index - 1];
    return previous !== undefined && step.atMs <= previous.atMs
      ? [`step ${String(index)} at ${String(step.atMs)} ms is not after the step before it`]
      : [];
  });
}

function shocksApart(plan: readonly PlannedStep[]): readonly string[] {
  const shocks = timesOf(plan, "shock");
  return shocks.flatMap((shock, index) => {
    const previous = shocks[index - 1];
    return previous !== undefined && shock - previous < MIN_SHOCK_GAP_MS
      ? [`the shock at ${String(shock)} ms is less than 110 s after the shock before it`]
      : [];
  });
}

function drugsAfterThirdShock(plan: readonly PlannedStep[]): readonly string[] {
  const third = timesOf(plan, "shock").at(2);
  const drugs = timesOf(plan, "drug");
  return drugs.flatMap((drug) =>
    third === undefined || drug <= third
      ? [`a drug at ${String(drug)} ms is not after the third shock`]
      : [],
  );
}

function adrenalineApart(plan: readonly PlannedStep[]): readonly string[] {
  const doses = drugTimes(plan, "adrenaline");
  return doses.flatMap((dose, index) => {
    const previous = doses[index - 1];
    if (previous === undefined) {
      return [];
    }
    const gap = dose - previous;
    return gap < MIN_ADRENALINE_GAP_MS || gap > MAX_ADRENALINE_GAP_MS
      ? [`the adrenaline at ${String(dose)} ms is ${String(gap)} ms after the dose before it`]
      : [];
  });
}

/**
 * Amiodarone: 300 mg after the third shock and 150 mg after the fifth, no other dose.
 */
function amiodaroneAfterShocks(plan: readonly PlannedStep[]): readonly string[] {
  const doses = drugDoses(plan, "amiodarone");
  const shocks = timesOf(plan, "shock");
  const wanted = [
    { doseText: "300 mg", shock: shocks.at(2) },
    { doseText: "150 mg", shock: shocks.at(4) },
  ];
  if (doses.length !== wanted.length) {
    return [`${String(doses.length)} doses of amiodarone, ${String(wanted.length)} are wanted`];
  }
  return wanted.flatMap((expected, index) => {
    const dose = doses.at(index);
    if (dose?.doseText !== expected.doseText) {
      return [
        `dose ${String(index + 1)} of amiodarone is ${String(dose?.doseText)}, ${expected.doseText} is wanted`,
      ];
    }
    return expected.shock === undefined || dose.atMs <= expected.shock
      ? [
          `amiodarone ${expected.doseText} at ${String(dose.atMs)} ms is not after shock ${String(index === 0 ? 3 : 5)}`,
        ]
      : [];
  });
}

function nothingAfterRosc(plan: readonly PlannedStep[]): readonly string[] {
  const rosc = firstOf(timesOf(plan, "rosc"));
  if (rosc === undefined) {
    return ["the plan has no ROSC"];
  }
  return plan.flatMap((step) => {
    if (step.atMs <= rosc) {
      return [];
    }
    if (step.action.kind === "cprOn") {
      return [`CPR starts at ${String(step.atMs)} ms, after ROSC`];
    }
    if (step.action.kind === "drug") {
      return [`a drug is given at ${String(step.atMs)} ms, after ROSC`];
    }
    return [];
  });
}

/** CPR is off at ROSC: the last step about CPR at or before ROSC stops it, whatever came before. */
function cprStoppedAtRosc(plan: readonly PlannedStep[]): readonly string[] {
  const rosc = firstOf(timesOf(plan, "rosc"));
  const last = plan.findLast(
    (step) =>
      rosc !== undefined &&
      step.atMs <= rosc &&
      (step.action.kind === "cprOn" || step.action.kind === "cprOff"),
  );
  return rosc !== undefined && last?.action.kind === "cprOff"
    ? []
    : ["CPR is still running at ROSC: its last step before ROSC does not stop it"];
}

function roomAroundShocks(plan: readonly PlannedStep[]): readonly string[] {
  const shocks = timesOf(plan, "shock");
  return plan.flatMap((step) =>
    step.action.kind === "shock"
      ? []
      : shocks
          .filter(
            (shock) => step.atMs > shock - SHOCK_BEFORE_MS && step.atMs < shock + SHOCK_AFTER_MS,
          )
          .map(
            (shock) =>
              `the step at ${String(step.atMs)} ms is inside the shock at ${String(shock)} ms`,
          ),
  );
}

/** How far after the last step the model looks for a proposal that opens later (one hour). */
const MODEL_HORIZON_MS = 3_600_000;

/** The commands that have nothing to act on and the tasks of an entered phase that are not done, from the scenario file. */
function scenarioViolations(plan: readonly PlannedStep[]): readonly string[] {
  const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
  if (scenario === undefined) {
    return [`the scenario ${RUN_SCENARIO_ID} is not built in`];
  }
  return simulatePlan(plan, scenario, MODEL_HORIZON_MS).violations;
}

/**
 * The proposals of the scenario that stand at a moment of a picture: none may, a team does not
 * leave a proposal of ROSC on the screen while the drugs are given. The model follows the scenario
 * file, so the proposal of a time transition ("5 minutes in this phase without ROSC") is found as well.
 */
export function proposalViolations(
  plan: readonly PlannedStep[],
  moments: PictureMoments,
): readonly string[] {
  const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
  if (scenario === undefined) {
    return [`the scenario ${RUN_SCENARIO_ID} is not built in`];
  }
  const { intervals } = simulatePlan(plan, scenario, MODEL_HORIZON_MS);
  return [moments.panelMs, moments.debriefingMs].flatMap((moment) =>
    proposalsOpenAt(intervals, moment).map(
      (proposal) =>
        `a proposal (${proposal.source}, transition ${String(proposal.transitionIndex)} of ${proposal.phaseId}) stands at ${String(moment)} ms`,
    ),
  );
}

/** How far before the last shock on the screen the phase of a picture may have been entered, in milliseconds. */
export const MAX_PHASE_AGE_BEFORE_SHOCK_MS = 10_000;

/**
 * The phase of the panel moment is entered close to the last shock before the moment: the time
 * transition of a phase counts from its entry, and the panel "Tasks" shows the countdown and the age
 * of the phase next to a shock that the picture shows. A phase "after the third shock" that is older
 * than that shock by a whole cycle contradicts the picture.
 */
export function phaseAgeViolations(
  plan: readonly PlannedStep[],
  moments: PictureMoments,
): readonly string[] {
  const scenario = findBuiltinScenario(RUN_SCENARIO_ID);
  if (scenario === undefined) {
    return [`the scenario ${RUN_SCENARIO_ID} is not built in`];
  }
  const { entries } = simulatePlan(plan, scenario, MODEL_HORIZON_MS);
  const phase = entries.findLast((entry) => entry.atMs <= moments.panelMs);
  const shock = timesOf(plan, "shock").findLast((time) => time <= moments.panelMs);
  if (phase === undefined || shock === undefined) {
    return ["the panel moment has no phase or no shock before it"];
  }
  return phase.atMs < shock - MAX_PHASE_AGE_BEFORE_SHOCK_MS
    ? [
        `the phase ${phase.phaseId} of the panel moment is entered at ${String(phase.atMs)} ms, ${String(shock - phase.atMs)} ms before the shock at ${String(shock)} ms`,
      ]
    : [];
}

/**
 * The clinical rules of the run that the landing page shows and the room the monitor needs
 * around a shock. A pure function: it returns one text per broken rule, none for a good plan.
 */
export function planViolations(plan: readonly PlannedStep[]): readonly string[] {
  return [
    ...timesNeverGoBack(plan),
    ...shocksApart(plan),
    ...drugsAfterThirdShock(plan),
    ...adrenalineApart(plan),
    ...amiodaroneAfterShocks(plan),
    ...nothingAfterRosc(plan),
    ...cprStoppedAtRosc(plan),
    ...roomAroundShocks(plan),
    ...scenarioViolations(plan),
  ];
}
