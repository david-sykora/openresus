import { describe, expect, it } from "vitest";

import { findBuiltinScenario } from "@openresus/scenario-engine";
import type { ScenarioDefinition } from "@openresus/scenario-engine";

import {
  KEY_TILE_IDS,
  TASK_TILE_IDS,
  currentPhaseOf,
  debriefingViolations,
  devicePatientViolations,
  expectedTileValues,
  panelMomentViolations,
  proposalOpenIn,
} from "./moment-checks.js";
import { RUN_PLAN } from "./run-plan.js";
import { DEVICE_SCENARIO_ID, PANEL_PHASE_ID, RUN_SCENARIO_ID } from "./scenes.js";

import type { PatientFacts, ScenarioLogFact } from "./moment-checks.js";

function scenarioOf(id: string): ScenarioDefinition {
  const scenario = findBuiltinScenario(id);
  if (scenario === undefined) {
    throw new Error(`The scenario ${id} is missing.`);
  }
  return scenario;
}

/** The patient of the first phase of `post-rosc-adult` as the snapshot shows it. */
const POST_ROSC: PatientFacts = {
  rhythmId: "sinus",
  hr: 98,
  spo2: 89,
  etco2: 46,
  rr: 9,
  systolic: 92,
  diastolic: 46,
  cprInProgress: false,
};

/** The patient of the phase after the third shock with CPR running. */
const VF_WITH_CPR: PatientFacts = {
  rhythmId: "vf-coarse",
  hr: null,
  spo2: null,
  etco2: 18,
  rr: 0,
  systolic: null,
  diastolic: null,
  cprInProgress: true,
};

/** The log at the panel moment: each of the first three shocks left a proposal that was confirmed. */
const GOOD_LOG: readonly ScenarioLogFact[] = [
  { kind: "phaseEntered", phaseId: "vf-first-cycle" },
  { kind: "proposed", phaseId: "" },
  { kind: "phaseEntered", phaseId: "vf-second-cycle" },
  { kind: "proposed", phaseId: "" },
  { kind: "phaseEntered", phaseId: "vf-after-second-shock" },
  { kind: "proposed", phaseId: "" },
  { kind: "phaseEntered", phaseId: PANEL_PHASE_ID },
];

/** The same log after the fourth shock, whose proposal nobody has answered. */
const STANDING_LOG: readonly ScenarioLogFact[] = [...GOOD_LOG, { kind: "proposed", phaseId: "" }];

describe("devicePatientViolations", () => {
  it("the device pictures use post-rosc-adult and its first phase: sinus 98, SpO2 89, EtCO2 46, rate 9, 92 over 46", () => {
    expect(DEVICE_SCENARIO_ID).toBe("post-rosc-adult");
    const patient = scenarioOf(DEVICE_SCENARIO_ID).phases.at(0)?.patient;
    expect(patient?.rhythmId).toBe("sinus");
    expect(patient?.rateBpm).toBe(98);
    expect(patient?.vitals).toMatchObject({
      spo2: 89,
      etco2: 46,
      rr: 9,
      systolic: 92,
      diastolic: 46,
    });
  });

  it("the patient of that phase has no difference, the check that holds the four device pictures to it", () => {
    expect(devicePatientViolations(POST_ROSC, scenarioOf(DEVICE_SCENARIO_ID))).toEqual([]);
  });

  it("a vital one off the value is allowed, two off is found, for every vital", () => {
    const scenario = scenarioOf(DEVICE_SCENARIO_ID);
    expect(devicePatientViolations({ ...POST_ROSC, hr: 99, spo2: 88 }, scenario)).toEqual([]);
    for (const key of ["hr", "spo2", "etco2", "rr", "systolic", "diastolic"] as const) {
      const wrong = devicePatientViolations({ ...POST_ROSC, [key]: 80 }, scenario);
      expect(wrong, key).toHaveLength(1);
    }
    expect(devicePatientViolations({ ...POST_ROSC, spo2: null }, scenario)).toHaveLength(1);
  });

  it("the sinus 80 of an unset patient is found, and so is another rhythm", () => {
    const scenario = scenarioOf(DEVICE_SCENARIO_ID);
    const unset = devicePatientViolations(
      { ...POST_ROSC, hr: 80, spo2: 98, etco2: 38, rr: 14, systolic: 120, diastolic: 80 },
      scenario,
    );
    expect(unset.join("\n")).toMatch(/the heart rate is 80, the scenario has 98/u);
    expect(
      devicePatientViolations({ ...POST_ROSC, rhythmId: "vf-coarse" }, scenario).join("\n"),
    ).toMatch(/the rhythm is vf-coarse, the scenario has sinus/u);
  });
});

describe("panelMomentViolations", () => {
  it("the run at 5:40 has coarse fibrillation, CPR running, the phase after the third shock and no proposal that stands", () => {
    expect(RUN_SCENARIO_ID).toBe("als-adult");
    expect(panelMomentViolations(VF_WITH_CPR, GOOD_LOG, scenarioOf(RUN_SCENARIO_ID))).toEqual([]);
  });

  it("each difference is found: sinus rhythm, no CPR, another phase, a proposal that stands", () => {
    const scenario = scenarioOf(RUN_SCENARIO_ID);
    expect(
      panelMomentViolations({ ...VF_WITH_CPR, rhythmId: "sinus" }, GOOD_LOG, scenario).join(),
    ).toMatch(/the rhythm is sinus/u);
    expect(
      panelMomentViolations({ ...VF_WITH_CPR, cprInProgress: false }, GOOD_LOG, scenario),
    ).toEqual(["CPR is not running"]);
    const rosc: readonly ScenarioLogFact[] = [
      ...GOOD_LOG,
      { kind: "phaseEntered", phaseId: "rosc" },
    ];
    expect(panelMomentViolations(VF_WITH_CPR, rosc, scenario).join()).toMatch(/the phase is rosc/u);
    expect(panelMomentViolations(VF_WITH_CPR, STANDING_LOG, scenario)).toEqual([
      "a proposal of the scenario stands",
    ]);
  });

  it("the phase and the proposal are read from the log: a phase entry closes a proposal, a dismissal too", () => {
    expect(currentPhaseOf([])).toBeUndefined();
    expect(currentPhaseOf(GOOD_LOG)).toBe(PANEL_PHASE_ID);
    expect(proposalOpenIn(GOOD_LOG)).toBe(false);
    expect(proposalOpenIn(STANDING_LOG)).toBe(true);
    expect(proposalOpenIn([...STANDING_LOG, { kind: "dismissed", phaseId: "" }])).toBe(false);
  });
});

describe("debriefingViolations", () => {
  const tiles = (): Map<string, string> =>
    new Map([
      ["cpr", "To CPR\n0:10\nstarted at 0:10"],
      ["firstShock", "To 1st shock\n1:05\n1:05 · 150 J"],
      ["adrenaline", "To adrenaline\n5:25\n5:25 · 2 doses"],
      ["shocks", "Shocks\n5\n150 · 200 · 200 · 200 · 200 J"],
      ["rosc", "To ROSC\n11:00\nROSC at 11:00"],
      ["runLength", "Run length\n15:10\nended"],
      ["task:first-shock", "1:05 within 2:00 · on time"],
      ["task:adrenaline", "5:27 within 2:00 · on time"],
      ["task:twelve-lead", "14:20"],
    ]);

  it("the key tiles hold the times and numbers of the plan", () => {
    expect([...expectedTileValues(RUN_PLAN)]).toEqual([
      ["cpr", "0:10"],
      ["firstShock", "1:05"],
      ["adrenaline", "5:25"],
      ["shocks", "5"],
      ["rosc", "11:00"],
    ]);
    expect([...KEY_TILE_IDS, ...TASK_TILE_IDS]).toHaveLength(9);
  });

  it("a debriefing with every tile filled and no removed device has no difference", () => {
    expect(debriefingViolations(tiles(), 0, RUN_PLAN)).toEqual([]);
  });

  it("a tile that says not yet, in English, Czech or Ukrainian, a missing tile and a task not done are found", () => {
    const english = tiles();
    english.set("rosc", "To ROSC not yet");
    expect(debriefingViolations(english, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile rosc says that something is missing/u,
    );
    const czech = tiles();
    czech.set("adrenaline", "Do adrenalinu zatím ne");
    expect(debriefingViolations(czech, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile adrenaline says that something is missing/u,
    );
    const ukrainian = tiles();
    ukrainian.set("adrenaline", "До адреналіну ще ні");
    expect(debriefingViolations(ukrainian, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile adrenaline says that something is missing/u,
    );
    const missing = tiles();
    missing.delete("shocks");
    expect(debriefingViolations(missing, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile shocks is missing/u,
    );
    const undone = tiles();
    undone.set("task:twelve-lead", "not done");
    expect(debriefingViolations(undone, 0, RUN_PLAN).join("\n")).toMatch(/task:twelve-lead says/u);
  });

  it("the number of shocks is a line of its own: three shocks of 150, 200 and 200 J are not five although the energies hold a 5", () => {
    const three = tiles();
    three.set("shocks", "Shocks\n3\n150 · 200 · 200 J");
    expect(debriefingViolations(three, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile shocks does not show 5/u,
    );
    const energies = tiles();
    energies.set("shocks", "Shocks\n3\n150 · 200 · 250 J");
    expect(debriefingViolations(energies, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile shocks does not show 5/u,
    );
  });

  it("a tile with another time than the plan, and a removed device in the log, are found", () => {
    const other = tiles();
    other.set("firstShock", "To 1st shock\n1:10");
    expect(debriefingViolations(other, 0, RUN_PLAN).join("\n")).toMatch(
      /the tile firstShock does not show 1:05/u,
    );
    expect(debriefingViolations(tiles(), 1, RUN_PLAN)).toEqual(["the log has 1 removed devices"]);
  });
});
