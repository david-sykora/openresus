import { describe, expect, it } from "vitest";

import { LocalizedTextSchema, TEXT_LOCALES } from "@openresus/protocol";

import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { mapTexts, scenarioIn } from "./import-scenario.test-support.js";
import { normalizeImportedTexts } from "./import-texts.js";
import { scenarioTexts } from "./scenario-texts.test-support.js";
import { phase, scenarioInput, task } from "./test-fixtures.test-support.js";

describe("SI-03 normalizeImportedTexts", () => {
  it("SI-03 a file in Czech only gets the Czech text as the English one and reports cs", () => {
    const result = normalizeImportedTexts(scenarioIn(["cs"]));

    expect(result.languages).toEqual(["cs"]);
    expect(result.textProblems).toEqual([]);
    expect(scenarioTexts(result.value).every(({ text }) => text.en === text.cs)).toBe(true);
    expect(scenarioTexts(result.value).length).toBeGreaterThan(20);
  });

  it("SI-03 a file in Ukrainian only gets the Ukrainian text as the English one and reports uk", () => {
    const result = normalizeImportedTexts(scenarioIn(["uk"]));

    expect(result.languages).toEqual(["uk"]);
    expect(scenarioTexts(result.value).every(({ text }) => text.en === text.uk)).toBe(true);
  });

  it("SI-03 a text in Czech and Ukrainian takes the English one from the Czech text", () => {
    const result = normalizeImportedTexts(scenarioIn(["cs", "uk"]));

    expect(result.languages).toEqual(["cs", "uk"]);
    expect(scenarioTexts(result.value).every(({ text }) => text.en === text.cs)).toBe(true);
  });

  it("SI-03 a mixed file: each text is filled on its own and the languages are listed in TEXT_LOCALES order", () => {
    const mixed = {
      ...scenarioInput(),
      title: { uk: "Ukr" },
      summary: { cs: "Cs" },
    };

    const result = normalizeImportedTexts(mixed);

    expect(result.languages).toEqual(["en", "cs", "uk"]);
    expect(result.value).toMatchObject({ title: { en: "Ukr", uk: "Ukr" }, summary: { en: "Cs" } });
  });

  it("SI-03 a text that has an English text keeps it", () => {
    const result = normalizeImportedTexts({ title: { en: "E", cs: "C" } });

    expect(result.value).toEqual({ title: { en: "E", cs: "C" } });
  });

  it("SI-03 a text with no language is a schema problem at the path of the text", () => {
    const broken = scenarioIn(["cs"], {
      title: {},
      phases: [
        phase(
          "first",
          [1, 2, 3].map((index) => task(`task-${String(index)}`, { label: { de: "x" } })),
          [],
        ),
      ],
    });

    const result = normalizeImportedTexts(broken);

    expect(result.textProblems.map((problem) => problem.path)).toEqual([
      "title",
      "phases.0.tasks.0.label",
      "phases.0.tasks.1.label",
      "phases.0.tasks.2.label",
    ]);
    expect(result.textProblems.every((problem) => problem.code === "schema")).toBe(true);
  });

  it("SI-03 an empty string is no language", () => {
    const result = normalizeImportedTexts({ title: { en: "", cs: "" } });

    expect(result.textProblems.map((problem) => problem.path)).toEqual(["title"]);
    expect(result.languages).toEqual([]);
  });

  it("SI-03 anything that is not a map is returned as it is", () => {
    expect(normalizeImportedTexts(null)).toEqual({ value: null, languages: [], textProblems: [] });
    expect(normalizeImportedTexts([1]).value).toEqual([1]);
    expect(normalizeImportedTexts({ title: "plain", phases: "x" }).value).toEqual({
      title: "plain",
      phases: "x",
    });
  });

  it("SI-03 does not change its input", () => {
    const input = scenarioIn(["cs"]);
    const before = JSON.stringify(input);

    normalizeImportedTexts(input);

    expect(JSON.stringify(input)).toBe(before);
  });

  it("SI-03 knows every text position of every built-in scenario (the walk is complete)", () => {
    for (const scenario of BUILTIN_SCENARIOS) {
      const czechOnly = mapTexts(scenario, (text) => ({ cs: text["cs"] }));

      const result = normalizeImportedTexts(czechOnly);

      expect(result.textProblems, scenario.id).toEqual([]);
      expect(
        scenarioTexts(result.value).every(
          ({ text }) => LocalizedTextSchema.safeParse(text).success,
        ),
        scenario.id,
      ).toBe(true);
      expect(result.languages).toEqual(["cs"]);
    }
    expect(TEXT_LOCALES).toContain("cs");
  });
});
