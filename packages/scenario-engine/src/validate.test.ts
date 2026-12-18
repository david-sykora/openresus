import { describe, expect, it } from "vitest";

import { compileChecklist } from "./compile-checklist.js";
import { SCENARIO_ERROR_CODES, SCENARIO_ISSUE_CODES, SCENARIO_WARNING_CODES } from "./issues.js";
import {
  REFERENCES,
  phase,
  scenarioInput,
  scenarioOf,
  task,
  transition,
} from "./test-fixtures.test-support.js";
import { perKgIssues } from "./validate-references.js";
import { validateScenario } from "./validate.js";

import type { ScenarioIssue, ScenarioIssueCode } from "./issues.js";
import type { ScenarioReferences } from "./validate-references.js";

/** A scenario with the given phases, no key tasks and no extra tasks. */
function withPhases(
  phases: readonly Record<string, unknown>[],
  extra: Readonly<Record<string, unknown>> = {},
): Record<string, unknown> {
  return scenarioInput({ phases, keyTasks: [], extraTasks: [], ...extra });
}

const SHOCK = { type: "defibrillate", minEnergyJ: 150 } as const;

/** A fixture: a file that fails with exactly one issue of its code, at its path. */
interface Fixture {
  readonly input: unknown;
  readonly path: string;
  /** The references to validate against; {@link REFERENCES} when absent. */
  readonly references?: ScenarioReferences;
}

/** The references with the rhythms that have a pulse. */
const PERFUSING_REFERENCES: ScenarioReferences = {
  ...REFERENCES,
  perfusingRhythmIds: ["sinus", "sinus-tachycardia", "vt-pulse"],
};

/** The vitals of a phase with a pulse that writes every vital itself. */
const FULL_VITALS = { spo2: 96, systolic: 120, diastolic: 80, rr: 16, etco2: 38 } as const;

/** One fixture for every code the validator reports; the type forces a fixture for a new code. */
const FIXTURES: Readonly<Record<ScenarioIssueCode, Fixture>> = {
  schema: { input: scenarioInput({ title: undefined }), path: "title" },
  unknownRhythm: {
    input: withPhases([phase("a", [], [], { patient: { rhythmId: "no-such-rhythm" } })]),
    path: "phases.0.patient.rhythmId",
  },
  unknownVital: {
    input: withPhases([
      phase("a", [], [transition("patient", "b", { vital: "lactate", below: 2, forMs: 0 })]),
      phase("b", [], []),
    ]),
    path: "phases.0.transitions.0.condition.vital",
  },
  duplicatePhaseId: {
    input: withPhases([phase("a", [], []), phase("a", [], [])]),
    path: "phases.1.id",
  },
  duplicateTaskId: {
    input: withPhases([phase("a", [task("x")], []), phase("b", [task("x")], [])]),
    path: "phases.1.tasks.0.id",
  },
  duplicateGroupId: {
    input: withPhases([phase("a", [], [])], {
      extraTasks: [{ id: "a", title: { en: "Skupina" }, tasks: [task("g-task")] }],
    }),
    path: "extraTasks.0.id",
  },
  unknownPhase: {
    input: withPhases([phase("a", [], [transition("time", "missing", { afterMs: 5 })])]),
    path: "phases.0.transitions.0.to",
  },
  backwardTransition: {
    input: withPhases([
      phase("a", [], [transition("time", "b", { afterMs: 5 })]),
      phase("b", [], [transition("time", "a", { afterMs: 5 })]),
    ]),
    path: "phases.1.transitions.0.to",
  },
  unknownTask: {
    input: withPhases([
      phase("a", [task("x")], [transition("task", "b", { tasks: ["x", "missing"] })]),
      phase("b", [], []),
    ]),
    path: "phases.0.transitions.0.condition.tasks.1",
  },
  unknownKeyTask: {
    input: withPhases([phase("a", [task("x")], [])], { keyTasks: ["x", "missing"] }),
    path: "keyTasks.1",
  },
  tooManyTasks: {
    input: withPhases(
      Array.from({ length: 20 }, (_v, phaseIndex) =>
        phase(
          `p-${String(phaseIndex)}`,
          Array.from({ length: 8 }, (_w, taskIndex) =>
            task(`t-${String(phaseIndex)}-${String(taskIndex)}`),
          ),
          [],
        ),
      ),
      { extraTasks: [{ id: "team", title: { en: "Team" }, tasks: [task("extra-one")] }] },
    ),
    path: "phases",
  },
  perKgWithoutWeight: { input: undefined, path: "phases.0.tasks.0.auto.minEnergyJPerKg" },
  emptyShockMatcher: {
    input: withPhases([phase("a", [task("x", { auto: { type: "defibrillate" } })], [])]),
    path: "phases.0.tasks.0.auto",
  },
  deteriorationWithoutRecovery: {
    input: withPhases([
      phase("a", [], [transition("time", "b", { afterMs: 5 })], { deterioration: true }),
      phase("b", [], [], { deterioration: true }),
    ]),
    path: "phases.0",
  },
  unreachablePhase: {
    input: withPhases([phase("a", [], []), phase("b", [], [])]),
    path: "phases.1",
  },
  shadowedTransition: {
    input: withPhases([
      phase("a", [], [transition("time", "b", { afterMs: 0 }), transition("monitor", "b", SHOCK)]),
      phase("b", [], []),
    ]),
    path: "phases.0.transitions.1",
  },
  perfusingPhaseWithoutVitals: {
    input: withPhases([
      phase("a", [], [], {
        patient: { rhythmId: "sinus", vitals: { ...FULL_VITALS, etco2: undefined } },
      }),
    ]),
    path: "phases.0.patient",
    references: PERFUSING_REFERENCES,
  },
};

/** The errors and warnings of a file. */
interface Issues {
  readonly errors: readonly ScenarioIssue[];
  readonly warnings: readonly ScenarioIssue[];
}

function fixtureOf(code: ScenarioIssueCode): Fixture {
  const found = new Map(Object.entries(FIXTURES)).get(code);
  if (found === undefined) {
    throw new Error(`no fixture for ${code}`);
  }
  return found;
}

function issuesOf(input: unknown): Issues {
  const { errors, warnings } = validateScenario(input, REFERENCES);
  return { errors, warnings };
}

describe("validateScenario", () => {
  it("accepts the test scenario without errors or warnings and returns the definition", () => {
    const result = validateScenario(scenarioInput(), REFERENCES);

    expect(result).toMatchObject({ ok: true, errors: [], warnings: [] });
    expect(result.definition?.id).toBe("test-scenario");
    expect(result.definition?.transitionMode).toBe("auto");
  });

  it("every code the validator exports has a fixture", () => {
    expect(Object.keys(FIXTURES).sort()).toEqual([...SCENARIO_ISSUE_CODES].sort());
    expect(new Set(SCENARIO_ISSUE_CODES).size).toBe(SCENARIO_ISSUE_CODES.length);
  });

  it.each(SCENARIO_ERROR_CODES.filter((code) => code !== "perKgWithoutWeight"))(
    "the fixture of the error %s fails with exactly that code and path",
    (code) => {
      const fixture = fixtureOf(code);
      const { errors } = issuesOf(fixture.input);

      expect(errors.map((e) => ({ code: e.code, path: e.path }))).toEqual([
        { code, path: fixture.path },
      ]);
      expect(validateScenario(fixture.input, REFERENCES).ok).toBe(false);
      expect(validateScenario(fixture.input, REFERENCES).definition).toBeUndefined();
    },
  );

  it.each(SCENARIO_WARNING_CODES)(
    "the fixture of the warning %s warns with exactly that code and path and still validates",
    (code) => {
      const fixture = fixtureOf(code);
      const result = validateScenario(fixture.input, fixture.references ?? REFERENCES);

      expect(result.warnings.map((w) => ({ code: w.code, path: w.path }))).toEqual([
        { code, path: fixture.path },
      ]);
      expect(result).toMatchObject({ ok: true, errors: [] });
      expect(result.definition).toBeDefined();
    },
  );

  it("warns about a phase with a pulse that leaves out vitals and names them, not about a phase with hemodynamics or without a pulse", () => {
    const result = validateScenario(
      withPhases([
        phase("a", [], [transition("instructor", "b", {})], {
          patient: { rhythmId: "sinus-tachycardia", vitals: { spo2: 94, rr: 22 } },
        }),
        phase("b", [], [transition("instructor", "c", {})], {
          patient: { rhythmId: "sinus", vitals: FULL_VITALS },
        }),
        phase("c", [], [transition("instructor", "d", {})], {
          patient: { rhythmId: "sinus", hemodynamics: "unstable" },
        }),
        phase("d", [], [], { patient: { rhythmId: "asystole" } }),
      ]),
      PERFUSING_REFERENCES,
    );

    expect(result.warnings).toEqual([
      {
        code: "perfusingPhaseWithoutVitals",
        path: "phases.0.patient",
        params: { missing: "systolic diastolic etco2" },
      },
    ]);
  });

  it("does not look for missing vitals without the rhythms that have a pulse", () => {
    const result = validateScenario(
      withPhases([phase("a", [], [], { patient: { rhythmId: "sinus" } })]),
      REFERENCES,
    );

    expect(result.warnings).toEqual([]);
  });

  it("exactly 160 tasks compile, 161 are an error", () => {
    const phases = Array.from({ length: 20 }, (_v, phaseIndex) =>
      phase(
        `p-${String(phaseIndex)}`,
        Array.from({ length: 8 }, (_w, taskIndex) =>
          task(`t-${String(phaseIndex)}-${String(taskIndex)}`),
        ),
        [],
      ),
    );

    expect(issuesOf(withPhases(phases)).errors).toEqual([]);
    expect(
      issuesOf(
        withPhases(phases, {
          extraTasks: [{ id: "team", title: { en: "T" }, tasks: [task("x")] }],
        }),
      ).errors.map((e) => e.code),
    ).toEqual(["tooManyTasks"]);
  });

  it.each([
    [1, true],
    [999_999, true],
    [1_000_000, false],
    [0, false],
  ])("the version %d is accepted: %s", (version, accepted) => {
    expect(validateScenario(scenarioInput({ version }), REFERENCES).ok).toBe(accepted);
  });

  it("the longest scenario compiles to a checklist", () => {
    const phases = Array.from({ length: 20 }, (_v, phaseIndex) =>
      phase(
        `p-${String(phaseIndex)}`,
        Array.from({ length: 8 }, (_w, taskIndex) =>
          task(`t-${String(phaseIndex)}-${String(taskIndex)}`),
        ),
        [],
      ),
    );
    const definition = scenarioOf({ phases, keyTasks: [], extraTasks: [], version: 999_999 });

    expect(compileChecklist(definition).items).toHaveLength(160);
  });

  it("an issue carries a code, a path and parameters but no text", () => {
    const [first] = issuesOf(FIXTURES.unknownRhythm.input).errors;

    expect(first).toEqual({
      code: "unknownRhythm",
      path: "phases.0.patient.rhythmId",
      params: { rhythmId: "no-such-rhythm" },
    });
  });

  it("a schema issue names the kind of the Zod problem and the path", () => {
    expect(issuesOf(scenarioInput({ estimatedMinutes: 0 })).errors).toEqual([
      { code: "schema", path: "estimatedMinutes", params: { zodCode: "too_small" } },
    ]);
    expect(issuesOf(scenarioInput({ extra: 1 })).errors).toEqual([
      { code: "schema", path: "", params: { zodCode: "unrecognized_keys" } },
    ]);
  });

  it("reports an input that is not an object as one schema issue", () => {
    expect(issuesOf("not a scenario").errors).toEqual([
      { code: "schema", path: "", params: { zodCode: "invalid_type" } },
    ]);
    expect(issuesOf(null).errors).toHaveLength(1);
  });

  it("reports the error of the weight check through the weightless path", () => {
    const definition = scenarioOf({
      phases: [phase("a", [task("x", { auto: { type: "defibrillate", minEnergyJPerKg: 4 } })], [])],
      keyTasks: [],
      extraTasks: [],
    });

    expect(perKgIssues(undefined, definition)).toEqual([
      {
        code: "perKgWithoutWeight",
        path: FIXTURES.perKgWithoutWeight.path,
        params: {},
      },
    ]);
    expect(perKgIssues(20, definition)).toEqual([]);
  });

  it("a per-kilogram bound passes when the patient has a weight", () => {
    expect(issuesOf(scenarioInput()).errors).toEqual([]);
  });

  it("an unknown rhythm in two phases is reported twice", () => {
    const input = withPhases([
      phase("a", [], [transition("time", "b", { afterMs: 1 })], { patient: { rhythmId: "x1" } }),
      phase("b", [], [], { patient: { rhythmId: "x2" } }),
    ]);

    expect(issuesOf(input).errors.map((e) => e.path)).toEqual([
      "phases.0.patient.rhythmId",
      "phases.1.patient.rhythmId",
    ]);
  });

  it("a transition to its own phase is a backward transition", () => {
    const input = withPhases([phase("a", [], [transition("time", "a", { afterMs: 1 })])]);

    expect(issuesOf(input).errors).toEqual([
      {
        code: "backwardTransition",
        path: "phases.0.transitions.0.to",
        params: { to: "a", from: "a" },
      },
    ]);
  });

  it("a needs task that no phase has is an unknown task", () => {
    const input = withPhases([
      phase("a", [task("x")], [transition("task", "b", { tasks: "all", needs: ["gone"] })]),
      phase("b", [], []),
    ]);

    expect(issuesOf(input).errors.map((e) => e.path)).toEqual([
      "phases.0.transitions.0.condition.needs.0",
    ]);
  });

  it("a task of an extra group counts for needs, key tasks and duplicates", () => {
    const input = withPhases(
      [
        phase("a", [task("x")], [transition("task", "b", { tasks: "all", needs: ["g-task"] })]),
        phase("b", [], []),
      ],
      {
        keyTasks: ["g-task"],
        extraTasks: [{ id: "team", title: { en: "Team" }, tasks: [task("g-task"), task("x")] }],
      },
    );

    expect(issuesOf(input).errors).toEqual([
      { code: "duplicateTaskId", path: "extraTasks.0.tasks.1.id", params: { id: "x" } },
    ]);
  });

  it("a monitor transition with an empty shock matcher is reported at its condition", () => {
    const input = withPhases([
      phase("a", [], [transition("monitor", "b", { type: "defibrillate" })]),
      phase("b", [], []),
    ]);

    expect(issuesOf(input).errors.map((e) => e.path)).toEqual(["phases.0.transitions.0.condition"]);
  });

  it("a shock matcher with only synchronized is not empty", () => {
    const input = withPhases([
      phase("a", [task("x", { auto: { type: "defibrillate", synchronized: true } })], []),
    ]);

    expect(issuesOf(input).errors).toEqual([]);
  });

  it("an empty shock matcher of an extra task is reported", () => {
    const input = withPhases([phase("a", [], [])], {
      extraTasks: [
        {
          id: "team",
          title: { en: "Team" },
          tasks: [task("g", { auto: { type: "defibrillate" } })],
        },
      ],
    });

    expect(issuesOf(input).errors.map((e) => e.path)).toEqual(["extraTasks.0.tasks.0.auto"]);
  });

  it("an unreachable phase is a warning, a reachable one is not", () => {
    const reachable = withPhases([
      phase("a", [], [transition("time", "c", { afterMs: 1 })]),
      phase("b", [], []),
      phase("c", [], []),
    ]);

    expect(issuesOf(reachable).warnings.map((w) => w.path)).toEqual(["phases.1"]);
  });

  it("a deteriorating phase that can reach a normal end does not warn", () => {
    const input = withPhases([
      phase("a", [], [transition("time", "b", { afterMs: 1 })], { deterioration: true }),
      phase("b", [], []),
    ]);

    expect(issuesOf(input).warnings).toEqual([]);
  });

  it("an instructor transition before another one shadows the later one", () => {
    const input = withPhases([
      phase(
        "a",
        [],
        [transition("instructor", "b", undefined), transition("time", "b", { afterMs: 9 })],
      ),
      phase("b", [], []),
    ]);

    expect(issuesOf(input).warnings).toEqual([
      { code: "shadowedTransition", path: "phases.0.transitions.1", params: {} },
    ]);
  });

  it("an instructor transition last, or a timed one after 1 ms, shadows nothing", () => {
    const input = withPhases([
      phase(
        "a",
        [],
        [
          transition("time", "b", { afterMs: 1 }),
          transition("monitor", "b", SHOCK),
          transition("instructor", "b", undefined),
        ],
      ),
      phase("b", [], []),
    ]);

    expect(issuesOf(input).warnings).toEqual([]);
  });

  it("returns the warnings together with the errors", () => {
    const input = withPhases([
      phase("a", [], []),
      phase("b", [], [], { patient: { rhythmId: "x" } }),
    ]);
    const result = validateScenario(input, REFERENCES);

    expect(result.ok).toBe(false);
    expect(result.errors.map((e) => e.code)).toEqual(["unknownRhythm"]);
    expect(result.warnings.map((w) => w.code)).toEqual(["unreachablePhase"]);
  });

  it("the returned definition is deep-frozen", () => {
    const { definition } = validateScenario(scenarioInput(), REFERENCES);

    expect(Object.isFrozen(definition)).toBe(true);
    expect(Object.isFrozen(definition?.phases)).toBe(true);
    expect(Object.isFrozen(definition?.phases[0])).toBe(true);
    expect(Object.isFrozen(definition?.phases[0]?.tasks[0]?.auto)).toBe(true);
    expect(() => {
      Reflect.set(definition?.phases[0] ?? {}, "id", "changed");
    }).not.toThrow();
    expect(definition?.phases[0]?.id).toBe("start");
  });

  it("does not change the input", () => {
    const input = scenarioInput();
    const before = JSON.stringify(input);

    validateScenario(input, REFERENCES);

    expect(JSON.stringify(input)).toBe(before);
  });
});
