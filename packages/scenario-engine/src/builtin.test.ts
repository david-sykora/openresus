import { describe, expect, it } from "vitest";

import { ALLOWED_DEVICE_ACTIONS, DeviceIdSchema, resolveLocalizedText } from "@openresus/protocol";
import type { DeviceId } from "@openresus/protocol";
import { evaluateChecklist, foldTimeline } from "@openresus/timeline";

import { findBuiltinScenario } from "./builtin/find-scenario.js";
import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { compileChecklist } from "./compile-checklist.js";
import { command, goTo, happen, mark, selected, shock, start, tick } from "./drive.test-support.js";
import { unsupportedActions } from "./required-actions.js";
import { summarizeScenario } from "./summarize.js";
import { REFERENCES } from "./test-fixtures.test-support.js";
import { validateScenario } from "./validate.js";

import type { Run } from "./drive.test-support.js";
import type { ScenarioDefinition } from "./schema.js";
import type { ScenarioReferences } from "./validate-references.js";

/** The built-in scenarios that wait for therapy: a shock, Sync, pacing or an analysis. */
const THERAPY_SCENARIOS: readonly string[] = [
  "acs-stemi",
  "als-adult",
  "als-child",
  "arrest-pregnancy",
  "bradycardia-pacing",
  "drowning",
  "hypothermic-arrest",
  "pulmonary-embolism",
  "tachycardia-pulse",
];

function alsAdult(): ScenarioDefinition {
  const found = findBuiltinScenario("als-adult");
  if (found === undefined) {
    throw new Error("no als-adult");
  }
  return found;
}

function builtin(id: string): ScenarioDefinition {
  const found = findBuiltinScenario(id);
  if (found === undefined) {
    throw new Error(`no ${id}`);
  }
  return found;
}

/** The payload of the entry the server writes when the pacing of a device captures. */
const CAPTURED = {
  deviceInstanceId: "123e4567-e89b-42d3-a456-426614174001",
  captured: true,
  mechanical: true,
} as const;

/** The key tasks of a run that are not met or were met after their deadline. */
function lateOrMissingKeyTasks(run: Run): readonly string[] {
  const evaluations = evaluateChecklist(run.rig.checklist, foldTimeline(run.log));
  return run.rig.definition.keyTasks.filter((task) => {
    const found = evaluations.find((item) => item.criterionId === task);
    return found?.state !== "met" || found.late;
  });
}

function played(): Run {
  const definition = alsAdult();
  return start(selected({ definition, checklist: compileChecklist(definition) }));
}

/** The rhythms of the test references and the ones the other scenarios use; `pnpm data:check` validates against the real catalogue. */
const REFERENCES_ALL: ScenarioReferences = {
  ...REFERENCES,
  rhythmIds: [
    ...REFERENCES.rhythmIds,
    "atrial-fibrillation",
    "av-block-3",
    "pea",
    "sinus-bradycardia",
    "svt",
  ],
};

/** The ids of the built-in scenarios in the order of the library table. */
const BUILTIN_IDS = [
  "als-adult",
  "als-child",
  "tachycardia-pulse",
  "traumatic-arrest",
  "post-rosc-adult",
  "acs-stemi",
  "acute-dyspnoea",
  "anaphylaxis",
  "arrest-pregnancy",
  "bradycardia-pacing",
  "chest-trauma",
  "child-trauma",
  "drowning",
  "head-injury",
  "hyperkalaemia",
  "hypothermic-arrest",
  "newborn-life-support",
  "poisoning",
  "post-rosc-child",
  "pulmonary-embolism",
  "seizure-hypoglycaemia",
  "sepsis",
  "sick-child-abcde",
  "stroke",
  "trauma-haemorrhage",
  "motorcycle-impalement",
] as const;

describe("the built-in scenarios", () => {
  it("the library holds exactly the listed scenarios", () => {
    expect(BUILTIN_SCENARIOS.map((scenario) => scenario.id).toSorted()).toEqual(
      [...BUILTIN_IDS].toSorted(),
    );
  });

  it.each(BUILTIN_IDS)("%s validates with zero errors and zero warnings", (id) => {
    const found = findBuiltinScenario(id);
    const result = validateScenario(JSON.parse(JSON.stringify(found)) as unknown, REFERENCES_ALL);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it.each(BUILTIN_IDS)(
    "%s has the extra category Communication and a second category, and key tasks",
    (id) => {
      const scenario = findBuiltinScenario(id);

      expect(scenario?.extraTasks.map((group) => group.title.en)).toContain("Communication");
      expect(scenario?.extraTasks.length).toBeGreaterThanOrEqual(2);
      expect(scenario?.keyTasks.length).toBeGreaterThan(0);
      expect(scenario?.phases.every((phase) => phase.description.en.length > 0)).toBe(true);
    },
  );

  it("OQ-384 OQ-863 als-child is a child scenario with per-kilogram energy (80 J at 20 kg) and 15:2", () => {
    const scenario = findBuiltinScenario("als-child");
    const shocks = compileChecklist(scenario ?? alsAdult()).items.filter(
      (item) => item.matcher?.entryType === "defibrillate",
    );

    expect(scenario?.patientGroup).toBe("child");
    expect(shocks.map((item) => item.matcher?.payloadAtLeast)).toEqual([{ energyJ: 80 }]);
    expect(JSON.stringify(scenario)).toContain("15:2");
  });

  it("tachycardia-pulse separates the synchronised shock from the unsynchronised one", () => {
    const scenario = findBuiltinScenario("tachycardia-pulse");
    const first = scenario?.phases.at(0);
    const conditions = first?.transitions.map((transition) => JSON.stringify(transition.condition));

    expect(conditions?.some((text) => text.includes('"synchronized":true'))).toBe(true);
    expect(first?.transitions.find((transition) => transition.deterioration === true)?.to).toBe(
      "vf-deterioration",
    );
  });

  it("traumatic-arrest starts in ask mode with one phase of four tasks that need all", () => {
    const scenario = findBuiltinScenario("traumatic-arrest");
    const first = scenario?.phases.at(0);

    expect(scenario?.transitionMode).toBe("ask");
    expect(first?.tasks).toHaveLength(4);
    expect(first?.transitions.at(0)?.condition).toEqual({ tasks: "all" });
  });

  it("post-rosc-adult falls into VF when the mean pressure stays below 65 mmHg for 4 minutes", () => {
    const first = findBuiltinScenario("post-rosc-adult")?.phases.at(0);
    const patient = first?.transitions.find((transition) => transition.source === "patient");

    expect(patient?.condition).toEqual({ vital: "mean", below: 65, forMs: 240_000 });
    expect(patient?.deterioration).toBe(true);
  });

  it("every AUTO matcher maps to a device action that at least one monitor model can send, or to a server entry", () => {
    const senders = (type: string): DeviceId[] =>
      DeviceIdSchema.options.filter((deviceId) => {
        const { [deviceId]: allowed } = ALLOWED_DEVICE_ACTIONS;
        return allowed.some((action) => action === type);
      });

    for (const scenario of BUILTIN_SCENARIOS) {
      for (const item of compileChecklist(scenario).items) {
        const type = item.matcher?.entryType;
        if (type !== undefined && type !== "pacingCaptureChanged") {
          expect({ id: scenario.id, task: item.id, sent: senders(type).length > 0 }).toEqual({
            id: scenario.id,
            task: item.id,
            sent: true,
          });
        }
      }
    }
  });

  it("NT-11 the built-in scenarios MonitorB8 cannot run are exactly the nine therapy scenarios", () => {
    const refused = BUILTIN_SCENARIOS.filter(
      (scenario) => unsupportedActions(scenario, ["monitor-b8"]).length > 0,
    ).map((scenario) => scenario.id);

    expect(refused).toEqual([...THERAPY_SCENARIOS].sort());
    expect(BUILTIN_SCENARIOS).toHaveLength(26);
    expect(BUILTIN_SCENARIOS.length - refused.length).toBe(17);
  });

  it("NT-11 the 12-lead-only scenarios and the ones without matchers are open to MonitorB8", () => {
    for (const id of ["post-rosc-adult", "stroke", "sepsis", "hyperkalaemia"]) {
      const scenario = findBuiltinScenario(id);
      expect(
        scenario === undefined ? ["missing"] : unsupportedActions(scenario, ["monitor-b8"]),
      ).toEqual([]);
    }
  });

  it("NT-11 MonitorL15 and MonitorC3 can run every built-in scenario", () => {
    for (const scenario of BUILTIN_SCENARIOS) {
      expect({ id: scenario.id, l15: unsupportedActions(scenario, ["monitor-l15"]) }).toEqual({
        id: scenario.id,
        l15: [],
      });
      expect({ id: scenario.id, c3: unsupportedActions(scenario, ["monitor-c3"]) }).toEqual({
        id: scenario.id,
        c3: [],
      });
    }
  });
});

/** The 16 built-in scenarios with a 12-lead matcher, which MonitorD3 cannot run (D3 MD-24). */
const SCENARIOS_WITH_TWELVE_LEAD = [
  "acute-dyspnoea",
  "acs-stemi",
  "post-rosc-adult",
  "hypothermic-arrest",
  "als-child",
  "bradycardia-pacing",
  "poisoning",
  "pulmonary-embolism",
  "als-adult",
  "post-rosc-child",
  "arrest-pregnancy",
  "drowning",
  "hyperkalaemia",
  "stroke",
  "tachycardia-pulse",
  "sepsis",
] as const;

/** The 10 built-in scenarios without a 12-lead matcher, which MonitorD3 can run. */
const SCENARIOS_WITHOUT_TWELVE_LEAD = [
  "anaphylaxis",
  "newborn-life-support",
  "child-trauma",
  "trauma-haemorrhage",
  "traumatic-arrest",
  "seizure-hypoglycaemia",
  "chest-trauma",
  "motorcycle-impalement",
  "head-injury",
  "sick-child-abcde",
] as const;

describe("scenario availability for MonitorD3", () => {
  it("NT-11 MonitorD3 can run exactly the built-in scenarios without a 12-lead matcher", () => {
    expect(BUILTIN_SCENARIOS).toHaveLength(26);
    for (const id of SCENARIOS_WITH_TWELVE_LEAD) {
      const scenario = findBuiltinScenario(id);
      expect({
        id,
        unsupported:
          scenario === undefined ? ["missing"] : unsupportedActions(scenario, ["monitor-d3"]),
      }).toEqual({ id, unsupported: ["twelveLeadAcquired"] });
    }
    for (const id of SCENARIOS_WITHOUT_TWELVE_LEAD) {
      const scenario = findBuiltinScenario(id);
      expect({
        id,
        unsupported:
          scenario === undefined ? ["missing"] : unsupportedActions(scenario, ["monitor-d3"]),
      }).toEqual({ id, unsupported: [] });
    }
  });

  it("NT-11 the two lists cover every built-in scenario once", () => {
    const listed = [...SCENARIOS_WITH_TWELVE_LEAD, ...SCENARIOS_WITHOUT_TWELVE_LEAD].sort();
    expect(listed).toEqual(BUILTIN_SCENARIOS.map((scenario) => scenario.id).sort());
    expect(SCENARIOS_WITH_TWELVE_LEAD).toHaveLength(16);
    expect(SCENARIOS_WITHOUT_TWELVE_LEAD).toHaveLength(10);
  });

  it("NT-11 als-child stays unavailable for MonitorD3 only because of its 12-lead matcher", () => {
    const scenario = findBuiltinScenario("als-child");
    const energyMatchers =
      scenario === undefined
        ? []
        : compileChecklist(scenario).items.flatMap((item) =>
            item.matcher?.entryType === "defibrillate" ? [item.matcher] : [],
          );
    expect(energyMatchers.length).toBeGreaterThan(0);
    expect(
      scenario === undefined ? ["missing"] : unsupportedActions(scenario, ["monitor-d3"]),
    ).toEqual(["twelveLeadAcquired"]);
  });
});

/** The 10 built-in scenarios MonitorG1 can run: they wait for neither a 12-lead nor an analysis (G1-PLT-070). */
const SCENARIOS_FOR_G1 = [
  "anaphylaxis",
  "chest-trauma",
  "child-trauma",
  "head-injury",
  "motorcycle-impalement",
  "newborn-life-support",
  "seizure-hypoglycaemia",
  "sick-child-abcde",
  "trauma-haemorrhage",
  "traumatic-arrest",
] as const;

/** The 6 scenarios that wait for an analysis as well as for a 12-lead (G1-PLT-070). */
const SCENARIOS_WITH_ANALYSIS = [
  "als-adult",
  "als-child",
  "arrest-pregnancy",
  "drowning",
  "hypothermic-arrest",
  "pulmonary-embolism",
] as const;

/** The 10 scenarios that wait for a 12-lead only (G1-PLT-070). */
const SCENARIOS_WITH_TWELVE_LEAD_ONLY = [
  "acs-stemi",
  "acute-dyspnoea",
  "bradycardia-pacing",
  "hyperkalaemia",
  "poisoning",
  "post-rosc-adult",
  "post-rosc-child",
  "sepsis",
  "stroke",
  "tachycardia-pulse",
] as const;

function unsupportedByG1(id: string): readonly string[] {
  const scenario = findBuiltinScenario(id);
  return scenario === undefined ? ["missing"] : unsupportedActions(scenario, ["monitor-g1"]);
}

describe("scenario availability for MonitorG1", () => {
  it("G1-PLT-070 NT-11 MonitorG1 can run exactly the 10 scenarios without a 12-lead and an analysis", () => {
    expect(BUILTIN_SCENARIOS).toHaveLength(26);
    for (const id of SCENARIOS_FOR_G1) {
      expect({ id, unsupported: unsupportedByG1(id) }).toEqual({ id, unsupported: [] });
    }
  });

  it("G1-PLT-070 NT-11 the other 16 name twelveLeadAcquired, and analysisStarted where the checklist waits for it", () => {
    for (const id of SCENARIOS_WITH_TWELVE_LEAD_ONLY) {
      expect({ id, unsupported: unsupportedByG1(id) }).toEqual({
        id,
        unsupported: ["twelveLeadAcquired"],
      });
    }
    for (const id of SCENARIOS_WITH_ANALYSIS) {
      expect({ id, unsupported: unsupportedByG1(id) }).toEqual({
        id,
        unsupported: ["analysisStarted", "twelveLeadAcquired"],
      });
    }
  });

  it("NT-11 the three lists cover every built-in scenario once", () => {
    const listed = [
      ...SCENARIOS_FOR_G1,
      ...SCENARIOS_WITH_ANALYSIS,
      ...SCENARIOS_WITH_TWELVE_LEAD_ONLY,
    ].sort();
    expect(listed).toEqual(BUILTIN_SCENARIOS.map((scenario) => scenario.id).sort());
    expect(SCENARIOS_WITH_ANALYSIS).toHaveLength(6);
    expect(SCENARIOS_WITH_TWELVE_LEAD_ONLY).toHaveLength(10);
  });

  it("NT-11 MonitorG1 can run exactly the scenarios MonitorD3 can, because both lack the 12-lead", () => {
    for (const scenario of BUILTIN_SCENARIOS) {
      expect({
        id: scenario.id,
        sameAsD3: unsupportedActions(scenario, ["monitor-g1"]).includes("twelveLeadAcquired"),
      }).toEqual({
        id: scenario.id,
        sameAsD3: unsupportedActions(scenario, ["monitor-d3"]).includes("twelveLeadAcquired"),
      });
    }
  });

  it("NT-11 a MonitorG1 with a MonitorL15 can run every built-in scenario", () => {
    for (const scenario of BUILTIN_SCENARIOS) {
      expect(unsupportedActions(scenario, ["monitor-g1", "monitor-l15"])).toEqual([]);
    }
  });
});

describe("the built-in scenarios", () => {
  it("contains als-adult and finds it by its id", () => {
    expect(BUILTIN_SCENARIOS.map((scenario) => scenario.id)).toContain("als-adult");
    expect(findBuiltinScenario("als-adult")).toBe(alsAdult());
    expect(findBuiltinScenario("no-such-scenario")).toBeUndefined();
  });

  it("the scenarios and their parts are frozen", () => {
    expect(Object.isFrozen(BUILTIN_SCENARIOS)).toBe(true);
    expect(Object.isFrozen(alsAdult())).toBe(true);
    expect(Object.isFrozen(alsAdult().phases[0]?.tasks)).toBe(true);
  });

  it("als-adult validates with zero errors and zero warnings", () => {
    const result = validateScenario(JSON.parse(JSON.stringify(alsAdult())) as unknown, REFERENCES);

    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it("als-adult has the phases of the story, the deterioration branch and two extra groups", () => {
    const scenario = alsAdult();

    expect(scenario.phases.map((phase) => phase.id)).toEqual([
      "vf-first-cycle",
      "vf-second-cycle",
      "vf-after-second-shock",
      "vf-after-third-shock",
      "refractory-vf",
      "rosc",
      "post-rosc",
      "handover",
      "asystole",
    ]);
    expect(scenario.phases.at(-1)).toMatchObject({ deterioration: true, transitions: [] });
    expect(scenario.keyTasks).toEqual(["first-shock", "adrenaline", "twelve-lead"]);
    expect(scenario.extraTasks.map((group) => group.title.en)).toEqual([
      "Communication",
      "Scene orientation",
    ]);
    expect(scenario.patient.weightKg).toBe(80);
    expect(summarizeScenario(scenario)).toMatchObject({ phaseCount: 9, extraTaskCount: 5 });
  });

  it("every VF phase leads to the asystole branch by time and onwards by the instructor", () => {
    const vfPhases = alsAdult().phases.slice(0, 5);

    for (const phase of vfPhases) {
      const targets = phase.transitions.map((transition) => [transition.source, transition.to]);
      expect(targets).toContainEqual(["time", "asystole"]);
      expect(targets).toContainEqual([
        "instructor",
        phase.id === "vf-after-third-shock" ? "refractory-vf" : "rosc",
      ]);
    }
  });

  it("als-adult is playable to ROSC: 150 J, 200 J, 200 J, adrenaline and amiodarone, then 200 J", () => {
    let run = played();
    run = shock(run, 150, 30_000);
    run = tick(run, 35_000);
    expect(run.state.phaseId).toBe("vf-second-cycle");

    run = shock(run, 200, 150_000);
    run = tick(run, 155_000);
    expect(run.state.phaseId).toBe("vf-after-second-shock");
    expect(run.effects.at(-1)).toEqual({ type: "setRhythm", rhythmId: "vf-coarse" });

    run = shock(run, 200, 270_000);
    run = tick(run, 275_000);
    expect(run.state.phaseId).toBe("vf-after-third-shock");
    expect(run.effects.at(-1)).toEqual({ type: "setRhythm", rhythmId: "vf-coarse" });

    run = mark(run, "adrenaline", 290_000);
    run = mark(run, "amiodarone", 300_000);
    run = shock(run, 200, 390_000);
    expect(run.state.pending?.transitionIndex).toBe(0);
    run = tick(run, 395_000);

    expect(run.state.phaseId).toBe("rosc");
    expect(run.effects.slice(-3)).toEqual([
      { type: "setRhythm", rhythmId: "sinus", rateBpm: 100 },
      { type: "setHemodynamics", value: "unstable", transitionMs: 0 },
      {
        type: "setVitals",
        vitals: { spo2: 92, etco2: 35, rr: 20, systolic: 90, diastolic: 60 },
        transitionMs: 0,
      },
    ]);
  });

  it.each([
    ["als-adult", 200],
    ["als-child", 80],
  ] as const)(
    "SC-OQ-42 %s: the drugs are tasks only after the third shock, and a team that shocks every two minutes meets every key task of the arrest in time",
    (id, energyJ) => {
      const definition = findBuiltinScenario(id) ?? alsAdult();
      const checklist = compileChecklist(definition);
      const phaseOfTask = (task: string): string | undefined =>
        definition.phases.find((phase) => phase.tasks.some((item) => item.id === task))?.id;
      expect(["adrenaline", "amiodarone"].map(phaseOfTask)).toEqual([
        "vf-after-third-shock",
        "vf-after-third-shock",
      ]);

      let run = start(selected({ definition, checklist }));
      const path = [run.state.phaseId];
      for (const shockAtMs of [60_000, 180_000, 300_000, 420_000]) {
        run = tick(shock(run, energyJ, shockAtMs), shockAtMs + 5_000);
        path.push(run.state.phaseId);
        if (run.state.phaseId === "vf-after-third-shock") {
          run = mark(run, "adrenaline", shockAtMs + 30_000);
          run = mark(run, "amiodarone", shockAtMs + 40_000);
        }
      }
      expect(path).toEqual([
        "vf-first-cycle",
        "vf-second-cycle",
        "vf-after-second-shock",
        "vf-after-third-shock",
        "rosc",
      ]);

      const evaluations = evaluateChecklist(checklist, foldTimeline(run.log));
      for (const task of ["first-shock", "adrenaline"]) {
        expect(evaluations.find((item) => item.criterionId === task)).toMatchObject({
          state: "met",
          late: false,
        });
      }
    },
  );

  it("hypothermic-arrest: one dose of adrenaline and no amiodarone below 30 °C open the transport, and every key task is met in time on the automatic path", () => {
    const definition = builtin("hypothermic-arrest");
    let run = start(selected({ definition, checklist: compileChecklist(definition) }));
    run = mark(run, "core-temperature", 50_000);
    run = tick(shock(run, 150, 60_000), 65_000);
    expect(run.state.phaseId).toBe("vf-below-thirty");
    run = mark(run, "third-shock", 300_000);
    run = mark(run, "adrenaline-once", 310_000);
    run = mark(run, "pause-shocks", 320_000);
    run = tick(run, 330_000);
    expect(run.state.phaseId).toBe("vf-below-thirty");
    run = tick(mark(run, "withhold-amiodarone", 340_000), 345_000);
    expect(run.state.phaseId).toBe("transport-decision");
    run = mark(run, "ecls-alert", 400_000);

    expect(lateOrMissingKeyTasks(run)).toEqual([]);
  });

  it("bradycardia-pacing: atropine is neither a key task nor a condition, and every key task is met in time on the automatic path", () => {
    const definition = builtin("bradycardia-pacing");
    const [first] = definition.phases;
    expect(definition.keyTasks).not.toContain("no-atropine");
    expect(first?.transitions.map((transition) => transition.condition)).not.toContainEqual(
      expect.objectContaining({ tasks: expect.arrayContaining(["no-atropine"]) as unknown }),
    );

    let run = start(selected({ definition, checklist: compileChecklist(definition) }));
    run = mark(run, "iv-access", 90_000);
    run = happen(
      run,
      "twelveLeadAcquired",
      {
        reportId: "123e4567-e89b-42d3-a456-426614174000",
        at: 150_000,
        windowStartMs: 140_000,
        ageYears: 74,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      },
      150_000,
      "device",
    );
    run = tick(mark(run, "pacing-decision", 180_000), 185_000);
    expect(run.state.phaseId).toBe("pacing-preparation");
    run = happen(run, "pacingCaptureChanged", CAPTURED, 300_000, "server");
    run = tick(run, 305_000);
    expect(run.state.phaseId).toBe("pacing-capture");
    for (const task of ["mechanical-capture", "output-margin", "reassess-after-capture"]) {
      run = mark(run, task, 320_000);
    }
    run = tick(run, 325_000);
    expect(run.state.phaseId).toBe("stabilised");
    run = mark(run, "pacing-centre-alert", 400_000);

    expect(lateOrMissingKeyTasks(run)).toEqual([]);
  });

  it("bradycardia-pacing: a team whose pacing captures in the first phase still meets the decision and the capture in time", () => {
    const definition = builtin("bradycardia-pacing");
    let run = start(selected({ definition, checklist: compileChecklist(definition) }));
    run = mark(run, "pacing-decision", 60_000);
    run = tick(happen(run, "pacingCaptureChanged", CAPTURED, 120_000, "server"), 125_000);

    expect(run.state.phaseId).toBe("pacing-capture");
    expect(lateOrMissingKeyTasks(run)).toEqual(["twelve-lead", "pacing-centre-alert"]);
  });

  it("refractory VF is entered by the instructor and a shock there leads to ROSC", () => {
    let run = played();
    run = goTo(run, "vf-after-third-shock", 10_000);
    run = command(run, { type: "fireTransition", transitionIndex: 2 }, 20_000);
    expect(run.state.phaseId).toBe("refractory-vf");

    run = shock(run, 200, 30_000);
    run = tick(run, 35_000);

    expect(run.state.phaseId).toBe("rosc");
  });

  it("plays from ROSC through post-ROSC care to the handover", () => {
    let run = played();
    run = command(run, { type: "fireTransition", transitionIndex: 2 }, 20_000);
    expect(run.state.phaseId).toBe("rosc");

    for (const [index, task] of ["confirm-rosc", "abcde", "raise-pressure"].entries()) {
      run = mark(run, task, 21_000 + index * 1_000);
    }
    run = tick(run, 30_000);
    expect(run.state.phaseId).toBe("post-rosc");

    run = mark(run, "spo2-target", 31_000);
    run = happen(
      run,
      "twelveLeadAcquired",
      {
        reportId: "123e4567-e89b-42d3-a456-426614174000",
        at: 32_000,
        windowStartMs: 20_000,
        ageYears: 62,
        ageDefaulted: false,
        sex: "male",
        sexDefaulted: false,
      },
      32_000,
      "device",
    );
    run = mark(run, "notify-receiving", 33_000);
    run = tick(run, 40_000);

    expect(run.state).toMatchObject({ phaseId: "handover", status: "ended", endCause: "finished" });
  });

  it("five minutes of VF without a shock end in the asystole branch", () => {
    let run = played();
    run = tick(run, 300_000);
    run = tick(run, 305_000);

    expect(run.state).toMatchObject({ phaseId: "asystole", status: "ended", endCause: "finished" });
    expect(run.effects.at(-1)).toEqual({ type: "setRhythm", rhythmId: "asystole" });
  });

  it("the first shock of 120 J does not move the scenario, one of 200 J does", () => {
    const weak = shock(played(), 120, 30_000);
    const strong = shock(played(), 200, 30_000);

    expect(weak.state.pending).toBeNull();
    expect(strong.state.pending?.transitionIndex).toBe(0);
  });
});

/** What each language writes after the number of minutes of a time transition. */
const TIME_LABEL: ReadonlyMap<"en" | "cs" | "uk", RegExp> = new Map([
  ["en", /^(?<minutes>\d+) minutes? in this phase( without ROSC$|: )/u],
  ["cs", /^(?<minutes>\d+) minut[ay]? v této fázi( bez ROSC$|: )/u],
  ["uk", /^(?<minutes>\d+) хвилин[аи]? у цій фазі( без ВСК$|: )/u],
]);

describe("the time transitions of the built-in scenarios", () => {
  it("every time transition names the minutes it counts in its phase, in en, cs and uk", () => {
    const wrong = BUILTIN_SCENARIOS.flatMap((scenario) =>
      scenario.phases.flatMap((phase) =>
        phase.transitions.flatMap((transition) => {
          if (transition.source !== "time") {
            return [];
          }
          const minutes = String(transition.condition.afterMs / 60_000);
          return [...TIME_LABEL].flatMap(([locale, pattern]) => {
            const text = resolveLocalizedText(transition.label, locale);
            return pattern.exec(text)?.groups?.["minutes"] === minutes
              ? []
              : [`${scenario.id} ${phase.id} (${locale}): ${text}`];
          });
        }),
      ),
    );

    expect(wrong).toEqual([]);
  });
});
