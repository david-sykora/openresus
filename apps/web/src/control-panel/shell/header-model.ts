import type { Translator } from "@openresus/i18n";
import type { ScenarioProgress } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

/** The scenario and the patient the header names at its left (MX-71). */
export interface RunTitle {
  /** The scenario title, or "Free run" without a scenario. */
  readonly title: string;
  /**
   * The line under the title: the patient text the setup shows for the scenario ("Male, 62 years,
   * 80 kg"), "no scenario · you control the patient" without a scenario; `undefined` for a scenario
   * this build has no file of, which has no patient to name.
   */
  readonly line: string | undefined;
}

/**
 * The title and the patient line of the run header (MX-71). The patient comes from the built-in
 * scenario file of the session, in the words of the setup's preview (`previewMeta` without the
 * phases and the time).
 *
 * @param t - The page translator.
 * @param progress - The scenario of the session; `undefined` for a session without one.
 * @param definition - The scenario file of that scenario in this build, if it has one.
 */
export function runTitleOf(
  t: Translator["t"],
  progress: ScenarioProgress | undefined,
  definition: ScenarioDefinition | undefined,
): RunTitle {
  if (progress === undefined) {
    return {
      title: t("controlPanel.run.header.free"),
      line: t("controlPanel.run.header.freeLine"),
    };
  }
  if (definition === undefined) {
    return { title: progress.title, line: undefined };
  }
  const { patient } = definition;
  return {
    title: progress.title,
    line: t("controlPanel.run.header.patient", {
      sex:
        patient.sex === "male"
          ? t("controlPanel.preparation.scenario.sexMale")
          : t("controlPanel.preparation.scenario.sexFemale"),
      age: patient.ageYears,
      weight: patient.weightKg,
    }),
  };
}
