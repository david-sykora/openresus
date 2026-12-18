import { useTranslator } from "../i18n/translator-context.js";
import { CreateSessionSection } from "./CreateSessionSection.js";
import { JoinSessionSection } from "./JoinSessionSection.js";
import styles from "./LandingActions.module.css";

import type { Component } from "solid-js";

/**
 * The action block (LL-02): the code group, a hairline, the "New training" group and under it the
 * medical disclaimer, so it is visible without scrolling (LL-11). The code group comes first because
 * more devices join than instructors create.
 */
export const LandingActions: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["actions"]}>
      <JoinSessionSection />
      <div class={styles["create"]}>
        <CreateSessionSection />
        <p class={styles["disclaimer"]}>{t("landing.about.disclaimer")}</p>
      </div>
    </div>
  );
};
