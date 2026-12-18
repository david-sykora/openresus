import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import { findBuiltinScenario } from "@openresus/scenario-engine";

import { progressOf } from "../scenario/scenario.test-support.js";
import { runTitleOf } from "./header-model.js";

const { t } = createTranslator({ locale: "en", catalogues });
const { t: tCs } = createTranslator({ locale: "cs", catalogues });
const { t: tUk } = createTranslator({ locale: "uk", catalogues });

describe("MX-71 the title of the run header", () => {
  it("MX-71 names the scenario in bold and the patient the setup shows for it under it", () => {
    const definition = findBuiltinScenario("als-adult");
    expect(definition).toBeDefined();
    const progress = progressOf({ title: "ALS adult" });
    const title = runTitleOf(t, progress, definition);
    expect(title.title).toBe("ALS adult");
    const { patient } = definition ?? { patient: { ageYears: 0, weightKg: 0, sex: "male" } };
    expect(title.line).toBe(
      `${patient.sex === "male" ? "Male" : "Female"}, ${String(patient.ageYears)} years, ${String(patient.weightKg)} kg`,
    );
  });

  it("MX-71 reads 'Free run' and 'no scenario · you control the patient' without a scenario", () => {
    expect(runTitleOf(t, undefined, undefined)).toEqual({
      title: "Free run",
      line: "no scenario · you control the patient",
    });
    expect(runTitleOf(tCs, undefined, undefined)).toEqual({
      title: "Volný běh",
      line: "bez scénáře · pacienta řídíte vy",
    });
    expect(runTitleOf(tUk, undefined, undefined)).toEqual({
      title: "Вільний прогін",
      line: "без сценарію · пацієнтом керуєте ви",
    });
  });

  it("MX-71 shows only the title for a scenario this build has no file of", () => {
    expect(runTitleOf(t, progressOf({ title: "Other" }), undefined)).toEqual({
      title: "Other",
      line: undefined,
    });
  });

  it("MX-71 words the patient line in Czech and Ukrainian like the setup", () => {
    const definition = findBuiltinScenario("als-adult");
    const progress = progressOf({ title: "ALS" });
    expect(runTitleOf(tCs, progress, definition).line).toMatch(
      /^(Muž|Žena), [\d.]+ let, [\d.]+ kg$/u,
    );
    expect(runTitleOf(tUk, progress, definition).line).toMatch(
      /^(Чоловік|Жінка), [\d.]+ (років|роки), [\d.]+ кг$/u,
    );
  });
});
