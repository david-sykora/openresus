import { describe, expect, it } from "vitest";

import {
  AutoMatcherSchema,
  PatientConditionSchema,
  SCENARIO_CATEGORIES,
  ScenarioFileSchema,
  TaskConditionSchema,
  TaskSchema,
  TimeConditionSchema,
  TransitionSchema,
} from "./schema.js";
import { phase, scenarioInput, task, transition } from "./test-fixtures.test-support.js";

function ok(value: unknown): boolean {
  return ScenarioFileSchema.safeParse(value).success;
}

function withPhase(overrides: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return scenarioInput({
    phases: [{ ...phase("start", [], []), ...overrides }],
    keyTasks: [],
    extraTasks: [],
  });
}

describe("ScenarioFileSchema fields", () => {
  it("accepts the test scenario and applies the default transition mode", () => {
    const parsed = ScenarioFileSchema.parse(scenarioInput());

    expect(parsed.transitionMode).toBe("auto");
    expect(parsed.id).toBe("test-scenario");
    expect(parsed.phases).toHaveLength(5);
  });

  it("keeps an explicit transition mode of ask", () => {
    expect(ScenarioFileSchema.parse(scenarioInput({ transitionMode: "ask" })).transitionMode).toBe(
      "ask",
    );
    expect(ok(scenarioInput({ transitionMode: "manual" }))).toBe(false);
  });

  it.each([
    ["a missing id", { id: undefined }],
    ["an id that is not kebab-case", { id: "Test Scenario" }],
    ["an id of 65 characters", { id: "a".repeat(65) }],
    ["schemaVersion 2", { schemaVersion: 2 }],
    ["a missing schemaVersion", { schemaVersion: undefined }],
    ["version 0", { version: 0 }],
    ["a fractional version", { version: 1.5 }],
    ["a missing title", { title: undefined }],
    ["an empty title", { title: { en: "" } }],
    ["a title of 201 characters", { title: { en: "x".repeat(201) } }],
    ["a missing summary", { summary: undefined }],
    ["a missing briefing", { briefing: undefined }],
    ["an unknown category", { category: "cardiac" }],
    ["an unknown patient group", { patientGroup: "elderly" }],
    ["a missing clock", { clock: undefined }],
    ["estimatedMinutes 0", { estimatedMinutes: 0 }],
    ["estimatedMinutes 121", { estimatedMinutes: 121 }],
    ["5 key tasks", { keyTasks: ["a", "b", "c", "d", "e"] }],
    ["no phases", { phases: [] }],
    ["an extra field", { points: 10 }],
    [
      "more than 4 groups of extra tasks",
      {
        extraTasks: Array.from({ length: 5 }, (_v, i) => ({
          id: `g-${String(i)}`,
          title: { en: "g" },
          tasks: [task(`t-${String(i)}`)],
        })),
      },
    ],
  ])("rejects %s", (_label, override) => {
    expect(ok(scenarioInput(override))).toBe(false);
  });

  it.each([
    ["estimatedMinutes 1", { estimatedMinutes: 1 }],
    ["estimatedMinutes 120", { estimatedMinutes: 120 }],
    ["4 key tasks", { keyTasks: ["a", "b", "c", "d"] }],
    ["no key tasks", { keyTasks: [] }],
    ["an id of 64 characters", { id: "a".repeat(64) }],
    ["no extra tasks", { extraTasks: [] }],
    [
      "4 groups of extra tasks",
      {
        extraTasks: Array.from({ length: 4 }, (_v, i) => ({
          id: `g-${String(i)}`,
          title: { en: "g" },
          tasks: [task(`t-${String(i)}`)],
        })),
      },
    ],
  ])("accepts %s", (_label, override) => {
    expect(ok(scenarioInput(override))).toBe(true);
  });

  it.each(SCENARIO_CATEGORIES)("accepts the category %s", (category) => {
    expect(ok(scenarioInput({ category }))).toBe(true);
  });

  it.each(["adult", "child", "newborn"])("accepts the patient group %s", (patientGroup) => {
    expect(ok(scenarioInput({ patientGroup }))).toBe(true);
  });

  it("allows 20 phases and rejects 21", () => {
    const phases = (count: number): Record<string, unknown>[] =>
      Array.from({ length: count }, (_v, index) => phase(`p-${String(index)}`, [], []));

    expect(ok(scenarioInput({ phases: phases(20), keyTasks: [], extraTasks: [] }))).toBe(true);
    expect(ok(scenarioInput({ phases: phases(21), keyTasks: [], extraTasks: [] }))).toBe(false);
  });
});

describe("the patient of a scenario", () => {
  const patient = (overrides: Record<string, unknown>): Record<string, unknown> => ({
    sex: "male",
    ageYears: 40,
    weightKg: 80,
    ...overrides,
  });

  it.each([
    [{ ageYears: 0 }],
    [{ ageYears: 0.1 }],
    [{ ageYears: 120 }],
    [{ weightKg: 0.5 }],
    [{ weightKg: 250 }],
    [{ history: { en: "Hypertenze" } }],
  ])("accepts the patient %j", (override) => {
    expect(ok(scenarioInput({ patient: patient(override) }))).toBe(true);
  });

  it.each([
    [{ ageYears: -1 }],
    [{ ageYears: 121 }],
    [{ weightKg: 0.49 }],
    [{ weightKg: 250.1 }],
    [{ sex: "unknown" }],
    [{ weightKg: undefined }],
    [{ ageYears: undefined }],
    [{ history: { en: "" } }],
    [{ blood: "0+" }],
  ])("rejects the patient %j", (override) => {
    expect(ok(scenarioInput({ patient: patient(override) }))).toBe(false);
  });
});

describe("the phase of a scenario", () => {
  it.each([
    ["a rate", { patient: { rhythmId: "vf-coarse", rateBpm: 300 } }],
    ["vitals", { patient: { rhythmId: "sinus", vitals: { spo2: 94, systolic: 110 } } }],
    ["a hemodynamic state", { patient: { rhythmId: "sinus", hemodynamics: "stable" } }],
    [
      "paced vitals",
      {
        patient: {
          rhythmId: "av-block-3",
          pacedVitals: { systolic: 104, diastolic: 62, spo2: 95 },
        },
      },
    ],
    ["deterioration", { deterioration: true }],
    ["findings", { findings: [{ label: { en: "Pupils" }, value: { en: "Narrow" } }] }],
  ])("accepts a phase with %s", (_label, override) => {
    expect(ok(withPhase(override))).toBe(true);
  });

  it.each([
    ["a rate of 301", { patient: { rhythmId: "sinus", rateBpm: 301 } }],
    ["a negative rate", { patient: { rhythmId: "sinus", rateBpm: -1 } }],
    ["an unknown vital", { patient: { rhythmId: "sinus", vitals: { lactate: 3 } } }],
    ["a vital out of its range", { patient: { rhythmId: "sinus", vitals: { spo2: 101 } } }],
    ["an unknown hemodynamic state", { patient: { rhythmId: "sinus", hemodynamics: "shock" } }],
    [
      "paced vitals without SpO2",
      { patient: { rhythmId: "sinus", pacedVitals: { systolic: 104, diastolic: 62 } } },
    ],
    [
      "a paced pressure out of its range",
      {
        patient: { rhythmId: "sinus", pacedVitals: { systolic: 251, diastolic: 62, spo2: 95 } },
      },
    ],
    ["no rhythm", { patient: {} }],
    ["a rhythm id that is not kebab-case", { patient: { rhythmId: "VF Coarse" } }],
    ["9 tasks", { tasks: Array.from({ length: 9 }, (_v, i) => task(`t-${String(i)}`)) }],
    [
      "7 transitions",
      { transitions: Array.from({ length: 7 }, () => transition("instructor", "x", undefined)) },
    ],
    [
      "13 findings",
      { findings: Array.from({ length: 13 }, () => ({ label: { en: "a" }, value: { en: "b" } })) },
    ],
    ["a missing description", { description: undefined }],
    ["an extra field", { prompt: "OK" }],
  ])("rejects a phase with %s", (_label, override) => {
    expect(ok(withPhase(override))).toBe(false);
  });

  it("allows 8 tasks and 6 transitions in a phase", () => {
    expect(
      ok(
        withPhase({
          tasks: Array.from({ length: 8 }, (_v, i) => task(`t-${String(i)}`)),
          transitions: Array.from({ length: 6 }, () => transition("instructor", "x", undefined)),
        }),
      ),
    ).toBe(true);
  });
});

describe("TaskSchema", () => {
  const taskOk = (value: unknown): boolean => TaskSchema.safeParse(value).success;

  it("accepts a task with every field", () => {
    expect(
      taskOk(
        task("first-shock", {
          auto: { type: "defibrillate", minEnergyJ: 150 },
          note: { en: "raise the blood pressure by hand after the dose" },
          deadlineMs: 120_000,
        }),
      ),
    ).toBe(true);
  });

  it.each([1_000, 3_600_000])("accepts a deadline of %d ms", (deadlineMs) => {
    expect(taskOk(task("a", { deadlineMs }))).toBe(true);
  });

  it.each([999, 3_600_001, 0, -1, 1500.5])("rejects a deadline of %d ms", (deadlineMs) => {
    expect(taskOk(task("a", { deadlineMs }))).toBe(false);
  });

  it.each([
    ["an id that is not kebab-case", task("First Shock")],
    ["no label", { id: "a" }],
    ["an empty label", task("a", { label: { en: "" } })],
    ["an extra field", task("a", { points: 1 })],
  ])("rejects a task with %s", (_label, value) => {
    expect(taskOk(value)).toBe(false);
  });
});

describe("AutoMatcherSchema", () => {
  const matcherOk = (value: unknown): boolean => AutoMatcherSchema.safeParse(value).success;

  it("accepts minEnergyJ 1 and refuses 0", () => {
    expect(matcherOk({ type: "defibrillate", minEnergyJ: 1 })).toBe(true);
    expect(matcherOk({ type: "defibrillate", minEnergyJ: 0 })).toBe(false);
  });

  it.each([
    [{ type: "defibrillate" }],
    [{ type: "defibrillate", minEnergyJ: 150 }],
    [{ type: "defibrillate", minEnergyJ: 2 }],
    [{ type: "defibrillate", minEnergyJ: 360 }],
    [{ type: "defibrillate", minEnergyJPerKg: 4 }],
    [{ type: "defibrillate", minEnergyJPerKg: 10 }],
    [{ type: "defibrillate", synchronized: true }],
    [{ type: "defibrillate", minEnergyJ: 100, synchronized: false }],
    [{ type: "syncChanged", on: true }],
    [{ type: "syncChanged", on: false }],
    [{ type: "pacingCaptured" }],
    [{ type: "twelveLeadAcquired" }],
    [{ type: "analysisStarted" }],
  ])("accepts the matcher %j", (value) => {
    expect(matcherOk(value)).toBe(true);
  });

  it.each([
    [{ type: "defibrillate", minEnergyJ: 0 }],
    [{ type: "defibrillate", minEnergyJ: 361 }],
    [{ type: "defibrillate", minEnergyJPerKg: 0 }],
    [{ type: "defibrillate", minEnergyJPerKg: 10.1 }],
    [{ type: "defibrillate", minEnergyJ: 150, minEnergyJPerKg: 4 }],
    [{ type: "defibrillate", synchronized: "yes" }],
    [{ type: "syncChanged" }],
    [{ type: "syncChanged", on: "yes" }],
    [{ type: "pacingCaptured", on: true }],
    [{ type: "twelveLeadAcquired", count: 2 }],
    [{ type: "nibpMeasured" }],
    [{}],
    ["defibrillate"],
  ])("rejects the matcher %j", (value) => {
    expect(matcherOk(value)).toBe(false);
  });
});

describe("the conditions of a transition", () => {
  it.each([
    [{ tasks: "all" }],
    [{ tasks: ["a"] }],
    [{ tasks: ["a", "b"], needs: ["c"] }],
    [{ tasks: "all", needs: ["x"] }],
    [{ tasks: Array.from({ length: 8 }, (_v, i) => `t-${String(i)}`) }],
  ])("a task condition accepts %j", (value) => {
    expect(TaskConditionSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    [{}],
    [{ tasks: [] }],
    [{ tasks: "any" }],
    [{ tasks: ["A"] }],
    [{ tasks: "all", needs: [] }],
    [{ tasks: Array.from({ length: 9 }, (_v, i) => `t-${String(i)}`) }],
  ])("a task condition rejects %j", (value) => {
    expect(TaskConditionSchema.safeParse(value).success).toBe(false);
  });

  it.each([
    [{ vital: "spo2", below: 80, forMs: 0 }],
    [{ vital: "systolic", above: 180, forMs: 3_600_000 }],
    [{ vital: "hr", below: 0, forMs: 5000 }],
  ])("a patient condition accepts %j", (value) => {
    expect(PatientConditionSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    [{ vital: "spo2", forMs: 5000 }],
    [{ vital: "spo2", below: 80, above: 90, forMs: 5000 }],
    [{ vital: "spo2", below: 80 }],
    [{ vital: "spo2", below: 80, forMs: -1 }],
    [{ vital: "spo2", below: 80, forMs: 3_600_001 }],
    [{ below: 80, forMs: 5000 }],
    [{ vital: "", below: 80, forMs: 5000 }],
  ])("a patient condition rejects %j", (value) => {
    expect(PatientConditionSchema.safeParse(value).success).toBe(false);
  });

  it.each([0, 1, 3_600_000])("a time condition accepts afterMs %d", (afterMs) => {
    expect(TimeConditionSchema.safeParse({ afterMs }).success).toBe(true);
  });

  it.each([-1, 3_600_001, 1.5, "5"])("a time condition rejects afterMs %j", (afterMs) => {
    expect(TimeConditionSchema.safeParse({ afterMs }).success).toBe(false);
  });
});

describe("TransitionSchema", () => {
  const transitionOk = (value: unknown): boolean => TransitionSchema.safeParse(value).success;

  it.each([
    transition("monitor", "x", { type: "analysisStarted" }),
    transition("task", "x", { tasks: "all" }),
    transition("patient", "x", { vital: "spo2", below: 80, forMs: 1000 }),
    transition("time", "x", { afterMs: 5000 }),
    transition("instructor", "x", undefined),
    transition("instructor", "x", {}),
    transition("time", "x", { afterMs: 5000 }, { deterioration: true }),
  ])("accepts %j", (value) => {
    expect(transitionOk(value)).toBe(true);
  });

  it("an instructor transition gets an empty condition", () => {
    expect(TransitionSchema.parse(transition("instructor", "x", undefined))).toMatchObject({
      source: "instructor",
      condition: {},
    });
  });

  it.each([
    ["a monitor source with a time condition", transition("monitor", "x", { afterMs: 5 })],
    ["a task source with a monitor condition", transition("task", "x", { type: "pacingCaptured" })],
    ["a time source without a condition", transition("time", "x", undefined)],
    ["an unknown source", transition("event", "x", {})],
    ["an instructor source with a condition", transition("instructor", "x", { afterMs: 5 })],
    ["a target that is not kebab-case", transition("time", "To Be", { afterMs: 5 })],
    ["no label", { source: "time", to: "x", condition: { afterMs: 5 } }],
    ["an extra field", transition("time", "x", { afterMs: 5 }, { probability: 0.5 })],
  ])("rejects %s", (_label, value) => {
    expect(transitionOk(value)).toBe(false);
  });
});

describe("the extra tasks of a scenario", () => {
  const group = (overrides: Record<string, unknown>): Record<string, unknown> => ({
    id: "team",
    title: { en: "Team" },
    tasks: [task("roles")],
    ...overrides,
  });

  it.each([[{}], [{ tasks: Array.from({ length: 8 }, (_v, i) => task(`t-${String(i)}`)) }]])(
    "accepts a group %j",
    (override) => {
      expect(ok(scenarioInput({ extraTasks: [group(override)] }))).toBe(true);
    },
  );

  it.each([
    [{ tasks: [] }],
    [{ tasks: Array.from({ length: 9 }, (_v, i) => task(`t-${String(i)}`)) }],
    [{ id: "Team" }],
    [{ title: undefined }],
    [{ weight: 2 }],
    [{ tasks: [task("t", { deadlineMs: 5000 })] }],
  ])("rejects a group %j", (override) => {
    expect(ok(scenarioInput({ extraTasks: [group(override)] }))).toBe(false);
  });
});
