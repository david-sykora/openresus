import { describe, expect, it } from "vitest";

import { MAX_LOCALIZED_TEXT_LENGTH, TEXT_LOCALES, resolveLocalizedText } from "@openresus/protocol";

import { findBuiltinScenario } from "./builtin/find-scenario.js";
import { BUILTIN_SCENARIOS } from "./builtin/scenarios.generated.js";
import { checklistIdOf } from "./compile-checklist.js";
import { missingTranslations, scenarioTexts } from "./scenario-texts.test-support.js";
import { REFERENCES, scenarioOf } from "./test-fixtures.test-support.js";
import { validateScenario } from "./validate.js";

import type { ScenarioDefinition } from "./schema.js";

/** The paths whose Czech text names the Czech emergency number, which the English text does not. */
const NATIONAL_NUMBER_TEXTS: ReadonlySet<string> = new Set([
  "als-adult briefing",
  "als-child briefing",
]);

/**
 * The built-in scenarios whose phases, tasks or transitions changed after their first version: a
 * stored run refers to them by position and id, so a change of them raises `version`.
 */
const CHANGED_VERSIONS: ReadonlyMap<string, number> = new Map([
  ["acs-stemi", 2],
  ["acute-dyspnoea", 2],
  ["arrest-pregnancy", 2],
  ["als-adult", 2],
  ["als-child", 2],
  ["bradycardia-pacing", 2],
  ["head-injury", 2],
  ["hypothermic-arrest", 2],
  ["motorcycle-impalement", 2],
  ["poisoning", 2],
  ["post-rosc-adult", 2],
  ["post-rosc-child", 2],
  ["seizure-hypoglycaemia", 2],
  ["sepsis", 2],
  ["sick-child-abcde", 2],
  ["stroke", 2],
  ["tachycardia-pulse", 2],
]);

const CZECH_LETTERS = /[ěščřžýáíéúůťďňó]/iu;

/** Letters that Ukrainian never uses, and a Czech letter in a Ukrainian text. */
const FORBIDDEN_UKRAINIAN = /[ыэъёЫЭЪЁěščřžýůňťďĚŠČŘŽÝŮŇŤĎ]/u;
const BAD_APOSTROPHE = /[\u0400-\u04FF]['\u02BC][\u0400-\u04FF]/u;
const MIXED_WORD = /(?=\p{L}*[A-Za-z])(?=\p{L}*[\u0400-\u04FF])\p{L}+/u;

const ENGLISH_NUMBER_WORDS: ReadonlyMap<string, number> = new Map([
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
  ["five-year-old", 5],
]);

const CZECH_NUMBER_WORDS: ReadonlyMap<string, number> = new Map([
  ["jeden", 1],
  ["jedna", 1],
  ["jedno", 1],
  ["dva", 2],
  ["dvě", 2],
  ["dvou", 2],
  ["tři", 3],
  ["čtyři", 4],
  ["čtyř", 4],
  ["pět", 5],
  ["šest", 6],
  ["sedm", 7],
  ["osm", 8],
  ["devět", 9],
  ["deset", 10],
  ["pětiletá", 5],
]);

/** The numbers of a text, digits and number words alike, sorted; the names SpO2 and EtCO2 hold no number. */
function numbersOf(text: string, words: ReadonlyMap<string, number>): readonly string[] {
  const tokens = text
    .replace(/\b(SpO2|EtCO2)\b/gu, "")
    .toLowerCase()
    .matchAll(/\d+[.,]?\d*|[\p{L}’-]+/gu);
  return [...tokens]
    .flatMap(([token]) => {
      if (/^\d/u.test(token)) {
        return [token.replace(",", ".").replace(/\.$/u, "")];
      }
      const value = words.get(token);
      return value === undefined ? [] : [String(value)];
    })
    .toSorted();
}

const UKRAINIAN_NUMBER_WORDS: ReadonlyMap<string, number> = new Map([
  ["два", 2],
  ["дві", 2],
  ["двох", 2],
  ["три", 3],
  ["трьох", 3],
  ["чотири", 4],
  ["чотирьох", 4],
  ["п’ять", 5],
  ["п’яти", 5],
  ["шість", 6],
  ["шести", 6],
  ["сім", 7],
  ["семи", 7],
  ["вісім", 8],
  ["восьми", 8],
  ["дев’ять", 9],
  ["дев’яти", 9],
  ["десять", 10],
  ["десяти", 10],
  ["п’ятирічна", 5],
  ["п’ятирічний", 5],
  ["п’ятирічного", 5],
  ["п’ятирічну", 5],
]);

const BUILTIN_IDS = BUILTIN_SCENARIOS.map((scenario) => scenario.id);

describe("the languages of the built-in scenarios", () => {
  it.each(BUILTIN_IDS)("%s has every language of TEXT_LOCALES in every text", (id) => {
    const scenario = findBuiltinScenario(id);

    expect(scenario === undefined ? ["no scenario"] : missingTranslations(scenario)).toEqual([]);
    expect(scenarioTexts(scenario).length).toBeGreaterThan(30);
  });

  it("names the scenario and the path of a text that lacks a language", () => {
    const original = findBuiltinScenario("als-adult");
    if (original === undefined) {
      throw new Error("no als-adult");
    }
    const copy: ScenarioDefinition = structuredClone(original);
    const [first] = copy.phases;
    if (first === undefined) {
      throw new Error("no phase");
    }
    const stripped: ScenarioDefinition = {
      ...copy,
      phases: [{ ...first, title: { en: first.title.en } }, ...copy.phases.slice(1)],
    };

    expect(missingTranslations(stripped)).toEqual([
      "als-adult: phases[0].title (cs)",
      "als-adult: phases[0].title (uk)",
    ]);
  });

  it("a scenario an author writes needs only English", () => {
    const authored = scenarioOf({
      title: { en: "Only English" },
      summary: { en: "A story" },
      briefing: { en: "For the team" },
      clock: { en: "since the collapse" },
    });
    const result = validateScenario(JSON.parse(JSON.stringify(authored)) as unknown, REFERENCES);

    expect(result.errors).toEqual([]);
    expect(missingTranslations(authored)).toContain("test-scenario: title (cs)");
    expect(missingTranslations(authored)).toContain("test-scenario: title (uk)");
    expect(missingTranslations(authored).filter((line) => line.endsWith("(en)"))).toEqual([]);
  });

  it.each(BUILTIN_IDS)(
    "%s keeps its version unless its phases, tasks or transitions changed, so its checklist id follows",
    (id) => {
      const scenario = findBuiltinScenario(id);
      const version = CHANGED_VERSIONS.get(id) ?? 1;

      expect(scenario?.version).toBe(version);
      expect(scenario === undefined ? "" : checklistIdOf(scenario)).toBe(
        `scenario:${id}:v${String(version)}`,
      );
    },
  );

  it.each(BUILTIN_IDS)("%s keeps every text within 200 characters", (id) => {
    const tooLong = scenarioTexts(findBuiltinScenario(id)).flatMap(({ path, text }) =>
      TEXT_LOCALES.filter(
        (locale) => resolveLocalizedText(text, locale).length > MAX_LOCALIZED_TEXT_LENGTH,
      ).map((locale) => `${id}: ${path} (${locale})`),
    );

    expect(tooLong).toEqual([]);
  });

  it.each(BUILTIN_IDS)("%s holds the same numbers in English and in Czech", (id) => {
    const different = scenarioTexts(findBuiltinScenario(id)).flatMap(({ path, text }) => {
      const english = numbersOf(text.en, ENGLISH_NUMBER_WORDS);
      const czech = numbersOf(text.cs ?? "", CZECH_NUMBER_WORDS);
      return NATIONAL_NUMBER_TEXTS.has(`${id} ${path}`) ||
        JSON.stringify(english) === JSON.stringify(czech)
        ? []
        : [`${id}: ${path}: en [${english.join(" ")}] cs [${czech.join(" ")}]`];
    });

    expect(different).toEqual([]);
  });

  it.each(["als-adult", "als-child"])(
    "%s names the emergency number in Czech and not in English",
    (id) => {
      const briefing = findBuiltinScenario(id)?.briefing;

      expect(briefing?.cs).toContain("155");
      expect(briefing?.en).not.toMatch(/\d{3}/u);
      expect(briefing?.en).toContain("emergency number");
    },
  );

  it.each(BUILTIN_IDS)("%s has no Czech letters in an English text", (id) => {
    const czech = scenarioTexts(findBuiltinScenario(id))
      .filter(({ text }) => CZECH_LETTERS.test(text.en))
      .map(({ path }) => `${id}: ${path}`);

    expect(czech).toEqual([]);
  });

  it.each(BUILTIN_IDS)(
    "%s uses the terms of the guidelines and no Czech abbreviations in English",
    (id) => {
      const english = scenarioTexts(findBuiltinScenario(id))
        .map(({ text }) => text.en)
        .join("\n");

      expect(english).not.toMatch(/\bKPR\b|\bTK\b|\bEKG\b|\bi\.v\.|\bi\.o\./u);
    },
  );

  it.each(BUILTIN_IDS)("%s holds the same numbers in English and in Ukrainian", (id) => {
    const different = scenarioTexts(findBuiltinScenario(id)).flatMap(({ path, text }) => {
      const english = numbersOf(text.en, ENGLISH_NUMBER_WORDS);
      const ukrainian = numbersOf(text.uk ?? "", UKRAINIAN_NUMBER_WORDS);
      return JSON.stringify(english) === JSON.stringify(ukrainian)
        ? []
        : [`${id}: ${path}: en [${english.join(" ")}] uk [${ukrainian.join(" ")}]`];
    });

    expect(different).toEqual([]);
  });

  it.each(["als-adult", "als-child"])(
    "%s names the emergency number in words, translated from English",
    (id) => {
      const briefing = findBuiltinScenario(id)?.briefing;

      expect(briefing?.uk).toContain("номер екстреної допомоги");
      expect(briefing?.uk).not.toMatch(/\d{3}/u);
    },
  );

  it.each(BUILTIN_IDS)("%s follows the typography of Ukrainian in every text", (id) => {
    const problems = scenarioTexts(findBuiltinScenario(id)).flatMap(({ path, text }) => {
      const ukrainian = text.uk ?? "";
      return [FORBIDDEN_UKRAINIAN, BAD_APOSTROPHE, MIXED_WORD]
        .filter((rule) => rule.test(ukrainian))
        .map(() => `${id}: ${path}`);
    });

    expect(problems).toEqual([]);
  });

  it("finds the forbidden forms", () => {
    expect(FORBIDDEN_UKRAINIAN.test("ёж")).toBe(true);
    expect(BAD_APOSTROPHE.test("об'єм")).toBe(true);
    expect(BAD_APOSTROPHE.test("об’єм")).toBe(false);
    expect(MIXED_WORD.test("pазом")).toBe(true);
    expect(MIXED_WORD.test("SpO2 і ЕКГ")).toBe(false);
  });

  it.each(BUILTIN_IDS)("%s has a Ukrainian text next to every Czech one", (id) => {
    const scenario = findBuiltinScenario(id);

    expect(scenario === undefined ? ["no scenario"] : missingTranslations(scenario)).toEqual([]);
    expect(
      scenarioTexts(scenario).filter(({ text }) => text.cs !== undefined && text.uk === undefined),
    ).toEqual([]);
  });
});
