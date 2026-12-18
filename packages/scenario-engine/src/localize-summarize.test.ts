import { describe, expect, it } from "vitest";

import { localizeScenario } from "./localize.js";
import { summarizeScenario } from "./summarize.js";
import { phase, scenarioOf, task, transition } from "./test-fixtures.test-support.js";

function bilingual(): ReturnType<typeof scenarioOf> {
  return scenarioOf({
    title: { cs: "Zkušební scénář", en: "Test scenario" },
    patient: {
      sex: "male",
      ageYears: 40,
      weightKg: 80,
      history: { cs: "Hypertenze", en: "Hypertension" },
    },
    phases: [
      phase(
        "a",
        [
          task("t1", {
            label: { cs: "Úkol", en: "Task" },
            note: { cs: "Poznámka", en: "Note" },
            auto: { type: "analysisStarted" },
          }),
          task("t2"),
        ],
        [transition("time", "b", { afterMs: 5 })],
        { title: { cs: "Začátek", en: "Start" } },
      ),
      phase("b", [], [], { deterioration: true }),
    ],
    keyTasks: ["t1"],
    extraTasks: [
      {
        id: "team",
        title: { cs: "Tým", en: "Team" },
        tasks: [task("e1", { auto: { type: "twelveLeadAcquired" } })],
      },
    ],
  });
}

describe("localizeScenario", () => {
  it("resolves every text to the English text where there is one", () => {
    const scenario = localizeScenario(bilingual(), "en");

    expect(scenario.title).toBe("Test scenario");
    expect(scenario.patient.history).toBe("Hypertension");
    expect(scenario.phases[0]?.title).toBe("Start");
    expect(scenario.phases[0]?.tasks[0]).toMatchObject({ label: "Task", note: "Note" });
    expect(scenario.extraTasks[0]?.title).toBe("Team");
  });

  it("falls back to English where Czech is missing", () => {
    const scenario = localizeScenario(
      scenarioOf({
        title: { en: "Only English" },
        summary: { en: "A story" },
        briefing: { en: "For the team" },
        clock: { en: "since the collapse" },
        phases: [
          phase("a", [task("t1", { label: { en: "Task" }, note: { en: "Note" } })], [], {
            description: { en: "Phase a" },
            title: { en: "Start" },
          }),
        ],
        keyTasks: [],
        extraTasks: [],
      }),
      "cs",
    );

    expect(scenario.title).toBe("Only English");
    expect(scenario.summary).toBe("A story");
    expect(scenario.briefing).toBe("For the team");
    expect(scenario.clock).toBe("since the collapse");
    expect(scenario.phases[0]?.title).toBe("Start");
    expect(scenario.phases[0]?.description).toBe("Phase a");
    expect(scenario.phases[0]?.tasks[0]).toMatchObject({ label: "Task", note: "Note" });
  });

  it("gives the English texts for en", () => {
    const scenario = localizeScenario(scenarioOf(), "en");

    expect(scenario.summary).toBe("A story for tests.");
    expect(scenario.briefing).toBe("For the team.");
    expect(scenario.clock).toBe("since the collapse");
    expect(scenario.phases[0]?.description).toBe("Description of phase start");
    expect(scenario.phases[0]?.tasks[0]).toMatchObject({ label: "Task shock-task" });
    expect(scenario.phases[0]?.transitions[0]?.label).toBe("To second");
  });

  it("gives the Czech texts for cs and keeps the structure", () => {
    const scenario = localizeScenario(bilingual(), "cs");

    expect(scenario).toMatchObject({
      id: "test-scenario",
      version: 3,
      title: "Zkušební scénář",
      category: "arrest",
      patientGroup: "child",
      transitionMode: "auto",
      estimatedMinutes: 10,
      keyTasks: ["t1"],
    });
    expect(scenario.patient).toEqual({
      sex: "male",
      ageYears: 40,
      weightKg: 80,
      history: "Hypertenze",
    });
    expect(scenario.phases[0]).toMatchObject({
      id: "a",
      rhythmId: "vf-coarse",
      deterioration: false,
    });
    expect(scenario.phases[0]?.transitions[0]).toMatchObject({
      to: "b",
      source: "time",
      deterioration: false,
    });
    expect(scenario.phases[1]?.deterioration).toBe(true);
    expect(scenario.phases[0]?.tasks[0]?.auto).toEqual({ type: "analysisStarted" });
  });

  it("leaves the history out when the patient has none", () => {
    expect(localizeScenario(scenarioOf(), "cs").patient.history).toBeUndefined();
  });

  it("does not change the scenario", () => {
    const definition = bilingual();
    const before = JSON.stringify(definition);

    localizeScenario(definition, "en");

    expect(JSON.stringify(definition)).toBe(before);
  });
});

describe("summarizeScenario", () => {
  it("counts phases, tasks, automatic tasks and extra tasks and lists the phase titles", () => {
    expect(summarizeScenario(bilingual())).toEqual({
      phaseCount: 2,
      taskCount: 2,
      autoTaskCount: 2,
      extraTaskCount: 1,
      estimatedMinutes: 10,
      phaseTitles: [
        { cs: "Začátek", en: "Start" },
        { en: "Phase b", cs: "Fáze b" },
      ],
    });
  });

  it("summarises the test scenario", () => {
    expect(summarizeScenario(scenarioOf())).toMatchObject({
      phaseCount: 5,
      taskCount: 7,
      autoTaskCount: 2,
      extraTaskCount: 1,
    });
  });
});
