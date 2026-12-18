import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./Gallery.module.css";
import { RunChipSamples, RunCompactSamples, RunSensorSamples } from "./RunControlSamples.js";
import { RunFaderSamples } from "./RunFaderSamples.js";
import { RunPanelSample, RunToastSamples } from "./RunOverlaySamples.js";

import type { Component } from "solid-js";

/**
 * The building blocks of the run screen on the paper surface (MX-08): faders, sensor switches,
 * chips, toasts, the panel and the compact icon button. No screen uses them yet.
 */
export const RunSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.run.runHeading")}</h2>
      <div class={styles["paperPanel"]}>
        <RunFaderSamples />
        <RunSensorSamples />
        <RunChipSamples />
        <RunCompactSamples />
        <RunToastSamples />
        <RunPanelSample />
      </div>
    </section>
  );
};
