import { describe, expect, it } from "vitest";

import { TEXT_LOCALES } from "@openresus/protocol";

import { findBuiltinScenario } from "./builtin/find-scenario.js";
import {
  ScenarioListItemSchema,
  ScenarioListResponseSchema,
  ScenarioLocaleQuerySchema,
  ScenarioLocaleSchema,
  listItemOf,
} from "./list-item.js";
import { scenarioOf } from "./test-fixtures.test-support.js";

describe("listItemOf (SR-07)", () => {
  it("SR-07 summarises a scenario for the picker in one language", () => {
    const item = listItemOf(scenarioOf(), "cs");

    expect(ScenarioListItemSchema.safeParse(item).success).toBe(true);
    expect(item).toMatchObject({
      id: "test-scenario",
      version: 3,
      title: "Zkušební scénář",
      category: "arrest",
      patientGroup: "child",
      patient: { sex: "female", ageYears: 5.5, weightKg: 20 },
      phaseCount: 5,
      deteriorationPhaseTitles: ["Fáze worse"],
    });
    expect(item.phaseTitles).toEqual([
      "Fáze start",
      "Fáze second",
      "Fáze third",
      "Fáze worse",
      "Fáze done",
    ]);
    expect(item.patient).not.toHaveProperty("history");
  });

  it("NT-10 carries the device actions the scenario needs, sorted", () => {
    expect(listItemOf(scenarioOf(), "en").deviceActions).toEqual(["defibrillate"]);
    expect(
      listItemOf(findBuiltinScenario("als-adult") ?? scenarioOf(), "en").deviceActions,
    ).toEqual(["analysisStarted", "defibrillate", "twelveLeadAcquired"]);
    expect(listItemOf(findBuiltinScenario("stroke") ?? scenarioOf(), "en").deviceActions).toEqual([
      "twelveLeadAcquired",
    ]);
  });

  it("SR-07 falls back to English when a text has no Czech version and uses Czech when it has", () => {
    const englishOnly = scenarioOf({
      title: { en: "Test scenario" },
      patient: { sex: "female", ageYears: 5.5, weightKg: 20, history: { en: "Healthy" } },
    });
    const bilingual = scenarioOf({
      title: { en: "Test scenario", cs: "Zkušební scénář" },
      patient: {
        sex: "female",
        ageYears: 5.5,
        weightKg: 20,
        history: { en: "Healthy", cs: "Zdravá" },
      },
    });

    expect(listItemOf(englishOnly, "cs")).toMatchObject({
      title: "Test scenario",
      patient: { history: "Healthy" },
    });
    expect(listItemOf(bilingual, "cs")).toMatchObject({
      title: "Zkušební scénář",
      patient: { history: "Zdravá" },
    });
    expect(listItemOf(bilingual, "en")).toMatchObject({
      title: "Test scenario",
      patient: { history: "Healthy" },
    });
  });

  it("SR-07 counts the tasks of the phases and the tasks that tick by themselves", () => {
    const alsAdult = findBuiltinScenario("als-adult");
    const item = alsAdult === undefined ? undefined : listItemOf(alsAdult, "cs");

    expect(item).toMatchObject({ phaseCount: 9, deteriorationPhaseTitles: ["Asystolie"] });
    expect(item?.autoTaskCount).toBeGreaterThan(0);
    expect(ScenarioListResponseSchema.safeParse(item === undefined ? [] : [item]).success).toBe(
      true,
    );
  });

  it("SR-07 the locale query defaults to English and accepts the languages of TEXT_LOCALES only", () => {
    expect(ScenarioLocaleQuerySchema.parse({})).toEqual({ locale: "en" });
    expect(ScenarioLocaleQuerySchema.parse({ locale: "en" })).toEqual({ locale: "en" });
    expect(ScenarioLocaleQuerySchema.parse({ locale: "cs" })).toEqual({ locale: "cs" });
    expect(ScenarioLocaleSchema.options).toEqual([...TEXT_LOCALES]);
    expect(ScenarioLocaleQuerySchema.safeParse({ locale: "de" }).success).toBe(false);
    expect(ScenarioLocaleQuerySchema.safeParse({ locale: "cs", extra: 1 }).success).toBe(false);
  });
});
