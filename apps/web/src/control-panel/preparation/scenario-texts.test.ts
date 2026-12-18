import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { listItemOf } from "../scenario/scenario-fixtures.test-support.js";
import { previewMetaOf, rowMetaOf } from "./scenario-step-model.js";

/** The count of a category card in a language. */
function count(locale: "en" | "cs" | "uk", n: number): string {
  return createTranslator({ locale, catalogues }).t("controlPanel.preparation.scenario.count", {
    count: n,
  });
}

describe("the count of a category card by the plural rules", () => {
  it("writes the Czech forms of the number of scenarios for 1, 2 and 5", () => {
    expect([1, 2, 4, 5, 6, 11].map((n) => count("cs", n))).toEqual([
      "1 scénář",
      "2 scénáře",
      "4 scénáře",
      "5 scénářů",
      "6 scénářů",
      "11 scénářů",
    ]);
  });

  it("writes 1 scenario and 2 scenarios in English", () => {
    expect([1, 2, 6].map((n) => count("en", n))).toEqual([
      "1 scenario",
      "2 scenarios",
      "6 scenarios",
    ]);
  });

  it("writes the Ukrainian forms for 1, 2, 5 and 21", () => {
    expect([1, 2, 5, 21].map((n) => count("uk", n))).toEqual([
      "1 сценарій",
      "2 сценарії",
      "5 сценаріїв",
      "21 сценарій",
    ]);
  });
});

/** The words of a count in the language of a test, as the models of the card and the preview build them. */
function countWords(locale: "en" | "cs" | "uk", cs: string, en: string, uk: string): string {
  if (locale === "cs") {
    return cs;
  }
  return locale === "en" ? en : uk;
}

/** The meta of the preview for a patient of a given age (SX-67). */
function meta(locale: "en" | "cs" | "uk", age: number): string {
  return createTranslator({ locale, catalogues }).t(
    "controlPanel.preparation.scenario.previewMeta",
    {
      sex: "x",
      count: age,
      weight: 80,
      tasks: countWords(locale, "22 úkolů", "22 tasks", "22 завдань"),
      auto: 3,
    },
  );
}

describe("SX-74 the age in the meta of the preview by the plural rules", () => {
  it("SX-74 writes the Czech forms of the age for 1, 2 and 62", () => {
    expect([1, 2, 4, 5, 62].map((age) => meta("cs", age).split(", ")[1])).toEqual([
      "1 rok",
      "2 roky",
      "4 roky",
      "5 let",
      "62 let",
    ]);
  });

  it("SX-74 writes 1 year and 62 years in English", () => {
    expect([1, 2, 62].map((age) => meta("en", age).split(", ")[1])).toEqual([
      "1 year",
      "2 years",
      "62 years",
    ]);
  });

  it("SX-74 writes the Ukrainian forms for 1, 2, 5, 21 and 62", () => {
    expect([1, 2, 5, 21, 62].map((age) => meta("uk", age).split(", ")[1])).toEqual([
      "1 рік",
      "2 роки",
      "5 років",
      "21 рік",
      "62 роки",
    ]);
  });

  it("SX-74 keeps the weight and the tasks of the meta in one line in every language, with no guideline label", () => {
    expect(meta("cs", 62)).toBe("x, 62 let, 80 kg · 22 úkolů · 3 automaticky");
    expect(meta("en", 62)).toBe("x, 62 years, 80 kg · 22 tasks · 3 automatic");
    expect(meta("uk", 62)).toBe("x, 62 роки, 80 кг · 22 завдань · 3 автоматично");
  });
});

/** The meta line of the card in a language (SX-65). */
function rowMeta(locale: "en" | "cs" | "uk", age: number): string {
  return createTranslator({ locale, catalogues }).t("controlPanel.preparation.scenario.rowMeta", {
    sex: "x",
    count: age,
    phases: countWords(locale, "8 fází", "8 phases", "8 фаз"),
    minutes: 25,
  });
}

describe("SX-65 the age in the meta line of the card by the plural rules", () => {
  it("SX-65 writes the forms of the age in Czech, English and Ukrainian", () => {
    expect(rowMeta("cs", 1)).toBe("x 1 rok · 8 fází · ~25 min");
    expect(rowMeta("cs", 2)).toBe("x 2 roky · 8 fází · ~25 min");
    expect(rowMeta("cs", 62)).toBe("x 62 let · 8 fází · ~25 min");
    expect(rowMeta("en", 1)).toBe("x 1 year · 8 phases · ~25 min");
    expect(rowMeta("en", 62)).toBe("x 62 years · 8 phases · ~25 min");
    expect([1, 2, 5, 21, 62].map((age) => rowMeta("uk", age).split(" · ")[0])).toEqual([
      "x 1 рік",
      "x 2 роки",
      "x 5 років",
      "x 21 рік",
      "x 62 роки",
    ]);
  });
});

/** The heading of the locked group in a language (SX-64). */
function locked(locale: "en" | "cs" | "uk", models: string): string {
  return createTranslator({ locale, catalogues }).t(
    "controlPanel.preparation.scenario.lockedTitle",
    { models, count: 16 },
  );
}

describe("SX-64 SX-74 the heading of the locked group and the list of the models", () => {
  it("SX-64 writes the heading with the models in every language", () => {
    expect(locked("cs", "MonitorD3")).toBe("Nelze s připojeným MonitorD3 · 16");
    expect(locked("en", "MonitorD3")).toBe("Not possible with the connected MonitorD3 · 16");
    expect(locked("uk", "MonitorD3")).toBe("Неможливо з підключеним MonitorD3 · 16");
  });
});

/** The number of the tasks of a phase in the preview in a language (SI-41, SI-45). */
function phaseTasks(locale: "en" | "cs" | "uk", tasks: number): string {
  return createTranslator({ locale, catalogues }).t(
    "controlPanel.preparation.scenario.previewPhases.tasks",
    { count: tasks },
  );
}

describe("SI-45 the number of tasks of a phase in the preview by the plural rules", () => {
  it("SI-45 writes the Czech forms of the number of tasks for 1, 2 and 5, and 1 task and 4 tasks in English", () => {
    expect([1, 2, 4, 5, 8].map((n) => phaseTasks("cs", n))).toEqual([
      "1 úkol",
      "2 úkoly",
      "4 úkoly",
      "5 úkolů",
      "8 úkolů",
    ]);
    expect([1, 4].map((n) => phaseTasks("en", n))).toEqual(["1 task", "4 tasks"]);
  });

  it("SI-45 writes the Ukrainian forms for 1, 4, 5 and 21 tasks", () => {
    expect([1, 4, 5, 21].map((n) => phaseTasks("uk", n))).toEqual([
      "1 завдання",
      "4 завдання",
      "5 завдань",
      "21 завдання",
    ]);
  });
});

/** The phases and the tasks of a scenario by the plural rules of each language, through the models of the card and the preview (SI-70). */
describe("SI-70 SX-65 SX-67 the counts of phases and tasks in the meta lines by the plural rules", () => {
  const meta = (locale: "en" | "cs" | "uk", phases: number, tasks: number): readonly string[] => {
    const { t } = createTranslator({ locale, catalogues });
    const item = listItemOf("x", { phaseCount: phases, taskCount: tasks, autoTaskCount: 0 });
    return [rowMetaOf(t, item), previewMetaOf(t, item)];
  };

  it("SI-70 writes the Czech forms of the numbers of phases and tasks for 1, 2 and 5", () => {
    expect(meta("cs", 1, 1)).toEqual([
      "Muž 62 let · 1 fáze · ~25 min",
      "Muž, 62 let, 80 kg · 1 úkol · 0 automaticky",
    ]);
    expect(meta("cs", 2, 2)[0]).toContain("2 fáze");
    expect(meta("cs", 2, 2)[1]).toContain("2 úkoly");
    expect(meta("cs", 5, 5)[0]).toContain("5 fází");
    expect(meta("cs", 5, 5)[1]).toContain("5 úkolů");
  });

  it("SI-70 writes 1 phase/task and 2 phases/tasks in English", () => {
    expect(meta("en", 1, 1)).toEqual([
      "Male 62 years · 1 phase · ~25 min",
      "Male, 62 years, 80 kg · 1 task · 0 automatic",
    ]);
    expect(meta("en", 3, 3)[0]).toContain("3 phases");
    expect(meta("en", 3, 3)[1]).toContain("3 tasks");
  });

  it("SI-70 writes the Ukrainian forms for 1, 2, 5 and 21", () => {
    expect([1, 2, 5, 21].map((n) => meta("uk", n, n)[0]?.split(" · ")[1])).toEqual([
      "1 фаза",
      "2 фази",
      "5 фаз",
      "21 фаза",
    ]);
    expect([1, 2, 5, 21].map((n) => meta("uk", n, n)[1]?.split(" · ")[1])).toEqual([
      "1 завдання",
      "2 завдання",
      "5 завдань",
      "21 завдання",
    ]);
  });
});
