import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { createPatientCatalogue } from "@openresus/physiology";
import { BUILTIN_SCENARIOS } from "@openresus/scenario-engine";
import type { AutoMatcher, ScenarioPhase } from "@openresus/scenario-engine";

const CATALOGUE = createPatientCatalogue();

/*
 * The thresholds below copy those of the shock advisory analysis (L15-AED-040, L15-AED-041):
 * COARSE_VF_MIN_MV, SHOCKABLE_VT_MIN_RATE_BPM and SHOCKABLE_VT_MIN_QRS_MS in
 * packages/device-sdk/src/shock-advisory/shock-decision.ts. The server may not import the device
 * SDK (rule server-has-no-ui of the dependency rules); the first test below fails when the
 * analysis changes and these copies do not.
 */

/** Peak-to-peak amplitude in mV from which the analysis advises a shock for VF (L15-AED-040). */
const SHOCKABLE_VF_MIN_MV = 0.2;

/** Lowest rate and shortest QRS of a VT the analysis advises a shock for (L15-AED-041). */
const SHOCKABLE_VT_MIN_RATE_BPM = 120;
const SHOCKABLE_VT_MIN_QRS_MS = 160;

/** One phase of a built-in scenario with the id of its scenario. */
interface BuiltinPhase {
  readonly scenarioId: string;
  readonly phase: ScenarioPhase;
}

const PHASES: readonly BuiltinPhase[] = BUILTIN_SCENARIOS.flatMap((scenario) =>
  scenario.phases.map((phase) => ({ scenarioId: scenario.id, phase })),
);

function isUnsynchronisedShock(matcher: AutoMatcher | undefined): boolean {
  return matcher?.type === "defibrillate" && matcher.synchronized !== true;
}

/** The ids of the tasks ticked by hand that ask for the next defibrillation. */
const SHOCK_TASK = /^(first|second|third|fourth|resume)-shocks?$/u;

/**
 * Whether the phase waits for a defibrillation: a task asks for one, or a monitor transition that
 * is not a deterioration (the wrong shock of a tachycardia) matches one.
 */
function waitsForShock(phase: ScenarioPhase): boolean {
  return (
    phase.tasks.some((task) => isUnsynchronisedShock(task.auto) || SHOCK_TASK.test(task.id)) ||
    phase.transitions.some(
      (transition) =>
        transition.source === "monitor" &&
        transition.deterioration !== true &&
        isUnsynchronisedShock(transition.condition),
    )
  );
}

/** Whether the shock advisory analysis advises a shock for the rhythm the phase sets. */
function isAdvisedShock(phase: ScenarioPhase): boolean {
  const rhythm = CATALOGUE.rhythm(phase.patient.rhythmId);
  if (rhythm === undefined) {
    return false;
  }
  const { peakToPeakMv, qrsMs } = rhythm.shockAdvisory;
  if (rhythm.generator.id === "fibrillation") {
    return peakToPeakMv >= SHOCKABLE_VF_MIN_MV;
  }
  const rateBpm = phase.patient.rateBpm ?? rhythm.shockAdvisory.rateBpm;
  return (
    rhythm.category === "nonPerfusing" &&
    rateBpm >= SHOCKABLE_VT_MIN_RATE_BPM &&
    qrsMs >= SHOCKABLE_VT_MIN_QRS_MS
  );
}

const SHOCK_PHASES = PHASES.filter(({ phase }) => waitsForShock(phase));

/** The source of the shock advisory decision, read as text because the server may not import it. */
function shockDecisionSource(): string {
  return readFileSync(
    new URL(
      "../../../../../packages/device-sdk/src/shock-advisory/shock-decision.ts",
      import.meta.url,
    ),
    "utf8",
  );
}

describe("the rhythms of the built-in phases", () => {
  it("L15-AED-040 L15-AED-041 the copied thresholds are those of the shock advisory analysis", () => {
    const source = shockDecisionSource();

    expect(source).toContain(`export const COARSE_VF_MIN_MV = ${String(SHOCKABLE_VF_MIN_MV)};`);
    expect(source).toContain(
      `export const SHOCKABLE_VT_MIN_RATE_BPM = ${String(SHOCKABLE_VT_MIN_RATE_BPM)};`,
    );
    expect(source).toContain(
      `export const SHOCKABLE_VT_MIN_QRS_MS = ${String(SHOCKABLE_VT_MIN_QRS_MS)};`,
    );
  });

  it("the built-in set has phases that wait for a shock, so the guard below runs", () => {
    expect(SHOCK_PHASES.length).toBeGreaterThan(10);
  });

  it("every phase that waits for a shock shows a rhythm the shock advisory analysis advises a shock for", () => {
    const notAdvised = SHOCK_PHASES.filter(({ phase }) => !isAdvisedShock(phase)).map(
      ({ scenarioId, phase }) => `${scenarioId} ${phase.id} (${phase.patient.rhythmId})`,
    );

    expect(notAdvised).toEqual([]);
  });
});

/**
 * The vitals a phase with a pulse writes itself. A phase that leaves one out shows the default of
 * the rhythm catalogue, which is the value of a healthy adult (120/80, SpO2 98 %, EtCO2 38).
 */
const PERFUSING_VITALS = ["spo2", "systolic", "diastolic", "rr", "etco2"] as const;

const PERFUSING_PHASES = PHASES.filter(
  ({ phase }) => CATALOGUE.rhythm(phase.patient.rhythmId)?.category === "perfusing",
);

describe("the vitals of the built-in phases with a pulse", () => {
  it("the built-in set has phases with a pulse, so the guard below runs", () => {
    expect(PERFUSING_PHASES.length).toBeGreaterThan(50);
  });

  it("every phase with a pulse sets SpO2, the pressure, the breathing rate and EtCO2 itself", () => {
    const incomplete = PERFUSING_PHASES.flatMap(({ scenarioId, phase }) => {
      const written = new Set(Object.keys(phase.patient.vitals ?? {}));
      const missing = PERFUSING_VITALS.filter((vital) => !written.has(vital));
      return missing.length === 0 ? [] : [`${scenarioId} ${phase.id}: ${missing.join(", ")}`];
    });

    expect(incomplete).toEqual([]);
  });
});
