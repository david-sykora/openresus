import { useTranslator } from "../../i18n/translator-context.js";
import { InfoTip } from "../InfoTip.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

/** The info toggletip, closed: an info button beside a label, and one whose panel has a link (PO-05). */
export const InfoSamples: Component = () => {
  const { t } = useTranslator();
  const ignore = (): void => {
    // The sample link only closes the panel. It opens nothing.
  };
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.infoTips")}</h2>
      <div class={styles["row"]}>
        <span>{t("controlPanel.ui.gallery.energy")}</span>
        <InfoTip
          label={t("controlPanel.ui.gallery.infoTip")}
          text={t("controlPanel.ui.gallery.infoTipText")}
        />
        <InfoTip
          label={t("controlPanel.ui.gallery.infoTipLinked")}
          text={t("controlPanel.ui.gallery.infoTipText")}
          action={{ label: t("controlPanel.ui.gallery.infoTipAction"), onSelect: ignore }}
        />
      </div>
    </section>
  );
};
