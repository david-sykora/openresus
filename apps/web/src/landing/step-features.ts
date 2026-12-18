import type { Translator } from "@openresus/i18n";

/** The four steps of "How it works". */
export type StepId = "create" | "connect" | "run" | "debrief";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * The feature list of a step, in the order of the design.
 *
 * @param t - The translator of the page.
 * @param step - The step.
 */
export function stepFeatures(t: Translate, step: StepId): readonly string[] {
  switch (step) {
    case "create":
      return [
        t("landing.steps.features.create.simulators"),
        t("landing.steps.features.create.profile"),
        t("landing.steps.features.create.scenarios"),
      ];
    case "connect":
      return [
        t("landing.steps.features.connect.responsive"),
        t("landing.steps.features.connect.touch"),
        t("landing.steps.features.connect.layout"),
        t("landing.steps.features.connect.devices"),
      ];
    case "run":
      return [
        t("landing.steps.features.run.ecg"),
        t("landing.steps.features.run.nibp"),
        t("landing.steps.features.run.pacing"),
        t("landing.steps.features.run.cardioversion"),
        t("landing.steps.features.run.modes"),
        t("landing.steps.features.run.co2"),
        t("landing.steps.features.run.temperature"),
        t("landing.steps.features.run.alarms"),
        t("landing.steps.features.run.rhythms"),
      ];
    case "debrief":
      return [
        t("landing.steps.features.debrief.prepare"),
        t("landing.steps.features.debrief.timeline"),
        t("landing.steps.features.debrief.keyTimes"),
        t("landing.steps.features.debrief.tasks"),
      ];
    default: {
      const unexpected: never = step;
      return unexpected;
    }
  }
}
