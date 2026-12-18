import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./Gallery.module.css";
import { PaperCodeSamples, PaperInkSamples } from "./PaperButtonSamples.js";
import { PaperChoiceSamples } from "./PaperChoiceSamples.js";
import { PaperAlertSamples, PaperDialogSample, PaperLinkSamples } from "./PaperTextSamples.js";

import type { Component } from "solid-js";

/**
 * The building blocks of the paper look on the paper surface (LK-10): the ink button, the code
 * field, the choice groups, the links and disclosures, the alert lines and the adaptive dialog. The
 * plain header is the header of this page.
 */
export const PaperSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.paperHeading")}</h2>
      <div class={styles["paperPanel"]}>
        <div class={styles["paperBlock"]}>
          <h3 class={styles["subheading"]}>{t("controlPanel.ui.gallery.paperHeader")}</h3>
          <p class={styles["paperNote"]}>{t("controlPanel.ui.gallery.paperHeaderNote")}</p>
        </div>
        <PaperInkSamples />
        <PaperCodeSamples />
        <PaperChoiceSamples />
        <PaperLinkSamples />
        <PaperAlertSamples />
        <PaperDialogSample />
      </div>
    </section>
  );
};
