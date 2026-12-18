import { useTranslator } from "../i18n/translator-context.js";
import styles from "./TestPattern.module.css";

import type { Component } from "solid-js";

/**
 * A checkerboard that fills its parent (the sub-stage surface of the device: 640 by 480, 800 by
 * 480 or 1280 by 1024, by model), to show how a logical surface is scaled and letterboxed into the
 * screen area.
 */
export const TestPattern: Component = () => {
  const { t } = useTranslator();
  return (
    <div class={styles["pattern"]} role="img" aria-label={t("common.dev.layout.testPattern")} />
  );
};
