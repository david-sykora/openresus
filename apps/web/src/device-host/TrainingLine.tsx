import { useTranslator } from "../i18n/translator-context.js";
import styles from "./TrainingLine.module.css";

import type { Component } from "solid-js";

/** Props of {@link TrainingLine}. */
export interface TrainingLineProps {
  /** The name of the device model, from its catalogue. */
  readonly deviceName: string;
  /** The code of the training. */
  readonly code: string;
}

/**
 * The line `<device name> · Training <code>` in the style of the picker's training line: the words in
 * the muted ink colour, the code in the monospaced face with letter spacing (DM-04, UI-33).
 */
export const TrainingLine: Component<TrainingLineProps> = (props) => {
  const { t } = useTranslator();
  return (
    <p class={styles["line"]}>
      <span>{`${props.deviceName} · ${t("common.deviceHost.picker.trainingLabel")}`}</span>{" "}
      <span class={styles["code"]} data-analytics-mask="">
        {props.code}
      </span>
    </p>
  );
};
