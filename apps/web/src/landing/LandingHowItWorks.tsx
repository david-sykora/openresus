import { useTranslator } from "../i18n/translator-context.js";
import { HowItWorks } from "./HowItWorks.js";
import styles from "./LandingHowItWorks.module.css";
import { STEPS_HEADING_ID } from "./steps-section.js";

import type { Component } from "solid-js";

/**
 * What the section "How it works" holds (LL-20, LL-42): its heading (visible to assistive technology
 * only, where the control of the first screen moves the focus, LL-43), the intro paragraph, the
 * ordered list of the four steps and the closing block with the licence sentence and the medical
 * disclaimer (LL-11). It is in the page after the first screen has painted, and no picture is
 * requested before its box comes near the viewport (LL-44).
 */
export const LandingHowItWorks: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["region"]}>
      <h2 id={STEPS_HEADING_ID} class={styles["heading"]} tabindex="-1">
        {t("landing.steps.title")}
      </h2>
      <p class={styles["intro"]}>{t("landing.hero.lead")}</p>
      <HowItWorks />
      <div class={styles["closing"]}>
        <p class={styles["licence"]}>{t("landing.about.licence")}</p>
        <p class={styles["disclaimer"]}>{t("landing.about.disclaimer")}</p>
      </div>
    </div>
  );
};
