import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import type { ScenarioImportProblem } from "@openresus/protocol";

import { positionsOf, problemLine } from "./import-problem-text.js";

const en = createTranslator({ locale: "en", catalogues }).t;
const cs = createTranslator({ locale: "cs", catalogues }).t;
const uk = createTranslator({ locale: "uk", catalogues }).t;

/** A problem of the validator. */
function problem(
  code: string,
  path: string,
  params: Readonly<Record<string, string | number | boolean>> = {},
): ScenarioImportProblem {
  return { code, path, params };
}

describe("SI-65 the sentence of a problem", () => {
  it("SI-65 words a YAML problem with the line and the column in the three languages and gives it no path", () => {
    const yaml: ScenarioImportProblem = {
      code: "yaml",
      path: "",
      params: { yamlCode: "BAD_INDENT" },
      line: 4,
      column: 7,
    };
    expect(problemLine(en, yaml)).toEqual({
      sentence: "Line 4, column 7: the file is not valid YAML.",
      path: undefined,
    });
    expect(problemLine(cs, yaml).sentence).toBe("Řádek 4, sloupec 7: soubor není platný YAML.");
    expect(problemLine(uk, yaml).sentence).toBe("Рядок 4, стовпець 7: файл не є коректним YAML.");
  });

  it("SI-65 words an alias and a file over the limits with sentences of their own", () => {
    const yaml = (yamlCode: string): ScenarioImportProblem => ({
      code: "yaml",
      path: "",
      params: { yamlCode },
      line: 3,
      column: 9,
    });
    expect(problemLine(en, yaml("ALIAS_NOT_ALLOWED")).sentence).toBe(
      "Line 3, column 9: aliases (*name) are not allowed.",
    );
    expect(problemLine(cs, yaml("ALIAS_NOT_ALLOWED")).sentence).toBe(
      "Řádek 3, sloupec 9: aliasy (*název) nejsou povolené.",
    );
    for (const code of ["TOO_MANY_TOKENS", "TOO_DEEP"]) {
      expect(problemLine(en, yaml(code)).sentence).toBe(
        "Line 3, column 9: the file is too large or nested too deeply.",
      );
    }
  });

  it("SI-65 words every error code of the validator with its parameters, the place by numbers and the path under it", () => {
    const cases: readonly [ScenarioImportProblem, string][] = [
      [
        problem("unknownRhythm", "phases.1.patient.rhythmId", { rhythmId: "vf-fine" }),
        "Phase 2: the rhythm “vf-fine” does not exist",
      ],
      [
        problem("unknownVital", "phases.0.transitions.2.condition.vital", { vital: "spo3" }),
        "Phase 1, transition 3: the vital sign “spo3” does not exist",
      ],
      [
        problem("duplicatePhaseId", "phases.2.id", { id: "a" }),
        "Phase 3: the phase id “a” is used more than once",
      ],
      [
        problem("duplicateTaskId", "phases.0.tasks.1.id", { id: "t" }),
        "Phase 1, task 2: the task id “t” is used more than once",
      ],
      [
        problem("duplicateGroupId", "extraTasks.1.id", { id: "g" }),
        "Extra tasks 2: the id “g” of a group of extra tasks is used more than once",
      ],
      [
        problem("unknownPhase", "phases.0.transitions.0.to", { to: "nowhere" }),
        "Phase 1, transition 1: the transition leads to the phase “nowhere”, which is not in the file",
      ],
      [
        problem("backwardTransition", "phases.2.transitions.0.to", { to: "a", from: "c" }),
        "Phase 3, transition 1: the transition from the phase “c” to “a” goes backward, transitions may only go forward",
      ],
      [
        problem("unknownTask", "extraTasks.0.tasks.1.needs.0", { id: "x" }),
        "Extra tasks 1, task 2: the task “x” is not in the file",
      ],
      [
        problem("unknownKeyTask", "keyTasks.3", { id: "k" }),
        "Key task 4: the key task “k” is not in the file",
      ],
      [
        problem("perKgWithoutWeight", "phases.0.tasks.0.auto.minEnergyJPerKg"),
        "Phase 1, task 1: an energy per kilogram needs the weight of the patient",
      ],
      [
        problem("emptyShockMatcher", "phases.0.transitions.0.condition"),
        "Phase 1, transition 1: the shock condition names neither an energy nor synchronisation",
      ],
      [
        problem("tooManyTasks", "phases", { count: 401, max: 400 }),
        "File: the scenario has 401 tasks, at most 400 are allowed",
      ],
    ];
    for (const [input, sentence] of cases) {
      const line = problemLine(en, input);
      expect(line.sentence).toBe(sentence);
      expect(line.path).toBe(input.path);
    }
  });

  it("SI-65 words a schema problem by the code of the Zod issue", () => {
    const text = (zodCode: string): string =>
      problemLine(en, problem("schema", "phases.0.title", { zodCode })).sentence;
    expect(text("invalid_type")).toBe("Phase 1: a required value is missing or has the wrong type");
    expect(text("unrecognized_keys")).toBe("Phase 1: contains an unknown field");
    expect(text("too_big")).toBe("Phase 1: the value is too long or too large");
    expect(text("too_small")).toBe("Phase 1: the value is too short or too small");
    expect(text("invalid_value")).toBe("Phase 1: the value is not valid");
    expect(text("custom")).toBe("Phase 1: the value is not valid");
    expect(text("invalid_union")).toBe("Phase 1: the value is not valid");
  });

  it("SI-65 names a place of the file itself 'File' and gives no path for an empty one", () => {
    expect(problemLine(en, problem("schema", "title", { zodCode: "invalid_type" }))).toEqual({
      sentence: "File: a required value is missing or has the wrong type",
      path: "title",
    });
    expect(
      problemLine(en, problem("schema", "", { zodCode: "invalid_type" })).path,
    ).toBeUndefined();
    expect(
      problemLine(en, problem("schema", "phases.x", { zodCode: "invalid_type" })).sentence,
    ).toMatch(/^File:/u);
  });

  it("SI-65 says an unknown code in a general way and does not fail", () => {
    expect(problemLine(en, problem("somethingNew", "phases.0")).sentence).toBe(
      "Phase 1: problem “somethingNew”",
    );
  });

  it("SI-65 SI-70 words the problems in Czech and Ukrainian with the plural-free forms of the sentences", () => {
    const input = problem("unknownPhase", "phases.1.transitions.0.to", { to: "x" });
    expect(problemLine(cs, input).sentence).toBe(
      "Fáze 2, přechod 1: přechod vede do fáze „x“, která v souboru není",
    );
    expect(problemLine(uk, input).sentence).toBe(
      "Фаза 2, перехід 1: перехід веде до фази «x», якої немає у файлі",
    );
  });

  it("SI-65 SE-05 inserts the parameters as text", () => {
    const line = problemLine(en, problem("unknownTask", "phases.0.tasks.0", { id: "<b>x</b>" }));
    expect(line.sentence).toContain("<b>x</b>");
  });
});

describe("SI-64 the positions of a path", () => {
  it("SI-64 counts the phase and the transition from 1", () => {
    expect(positionsOf("phases.2.transitions.0")).toEqual({ phase: 3, transition: 1 });
    expect(positionsOf("phases.0")).toEqual({ phase: 1, transition: undefined });
    expect(positionsOf("phases.0.tasks.1")).toEqual({ phase: 1, transition: undefined });
    expect(positionsOf("extraTasks.0")).toEqual({ phase: undefined, transition: undefined });
    expect(positionsOf("")).toEqual({ phase: undefined, transition: undefined });
    expect(positionsOf("phases.x")).toEqual({ phase: undefined, transition: undefined });
  });
});
