import type { Translator } from "@openresus/i18n";
import type { ScenarioListItem } from "@openresus/scenario-engine/authoring";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * The meta of the preview (SX-67): the patient with the age in the plural form of the language and
 * the tasks, without a guideline label or the version, in one line ("Male, 62 years, 80 kg · 22
 * tasks · 3 automatic"); the numbers of tasks and phases have their own plural forms ("1 task", "2
 * tasks").
 *
 * @param t - The page translator.
 * @param item - The scenario of the list.
 */
export function previewMetaOf(t: Translate, item: ScenarioListItem): string {
  return t("controlPanel.preparation.scenario.previewMeta", {
    sex:
      item.patient.sex === "male"
        ? t("controlPanel.preparation.scenario.sexMale")
        : t("controlPanel.preparation.scenario.sexFemale"),
    count: item.patient.ageYears,
    weight: item.patient.weightKg,
    tasks: t("controlPanel.preparation.scenario.previewPhases.tasks", { count: item.taskCount }),
    auto: item.autoTaskCount,
  });
}

/**
 * The muted line under the title of the card "Chosen scenario" (SX-65): the patient with the age in
 * the plural form of the language, the phases and the time, without the weight and
 * the version ("Male 62 years · 8 phases · ~25 min").
 *
 * @param t - The page translator.
 * @param item - The scenario of the list.
 */
export function rowMetaOf(t: Translate, item: ScenarioListItem): string {
  return t("controlPanel.preparation.scenario.rowMeta", {
    sex:
      item.patient.sex === "male"
        ? t("controlPanel.preparation.scenario.sexMale")
        : t("controlPanel.preparation.scenario.sexFemale"),
    count: item.patient.ageYears,
    phases: t("controlPanel.preparation.scenario.phaseCount", { count: item.phaseCount }),
    minutes: item.estimatedMinutes,
  });
}
