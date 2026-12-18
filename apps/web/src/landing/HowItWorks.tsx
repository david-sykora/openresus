import { useTranslator } from "../i18n/translator-context.js";
import { DevicePicture } from "./DevicePicture.js";
import { FramedPicture } from "./FramedPicture.js";
import styles from "./HowItWorks.module.css";
import { HowStep } from "./HowStep.js";
import { PanelPicture } from "./PanelPicture.js";
import { stepFeatures } from "./step-features.js";

import type { Component } from "solid-js";

/**
 * The four steps of "How it works" as an ordered list, each with a heading, the step sentence, its
 * picture (steps 2 and 3 with a radio selector) and its bullets (LL-21..LL-23). The list is in the
 * fixed order create, connect, run, debrief.
 */
export const HowItWorks: Component = () => {
  const { t } = useTranslator();
  return (
    <ol class={styles["list"]}>
      <HowStep
        number={1}
        heading={t("landing.steps.heading.create")}
        lead={t("landing.steps.create")}
        features={stepFeatures(t, "create")}
      >
        <FramedPicture view="session-setup" alt={t("landing.steps.pictures.session")} />
      </HowStep>
      <HowStep
        number={2}
        heading={t("landing.steps.heading.connect")}
        lead={t("landing.steps.connect")}
        features={stepFeatures(t, "connect")}
      >
        <DevicePicture />
      </HowStep>
      <HowStep
        number={3}
        heading={t("landing.steps.heading.run")}
        lead={t("landing.steps.lead")}
        features={stepFeatures(t, "run")}
        shortFeatures
      >
        <PanelPicture />
      </HowStep>
      <HowStep
        number={4}
        heading={t("landing.steps.heading.debrief")}
        lead={t("landing.steps.debrief")}
        features={stepFeatures(t, "debrief")}
      >
        <FramedPicture view="panel-debriefing" alt={t("landing.steps.pictures.debriefing")} />
      </HowStep>
    </ol>
  );
};
