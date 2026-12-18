import { classNames } from "./class-names.js";
import styles from "./InlineAlert.module.css";
import { AlertCircleIcon, InfoCircleIcon } from "./paper-icons.js";

import type { Component } from "solid-js";

/** How an {@link InlineAlert} speaks: `error` is an alert in the error colour, `status` a polite status. */
export type InlineAlertTone = "error" | "status";

/** Props of {@link InlineAlert}. */
export interface InlineAlertProps {
  /** How the line looks and what role it has. */
  readonly tone: InlineAlertTone;
  /** The text of the line. */
  readonly text: string;
  /** Id of the line, so a field can name it in `aria-describedby`. */
  readonly id?: string | undefined;
}

/**
 * A line of an icon and a text under the control it speaks about (LK-08). An `error` has
 * `role="alert"`, the error colour on text and icon and weight 500; a `status` has `role="status"`
 * and the ink colour with a neutral icon. The icon is 20 px and hidden from assistive technology;
 * the text wraps under itself, not under the icon.
 */
export const InlineAlert: Component<InlineAlertProps> = (props) => {
  return (
    <p
      id={props.id}
      class={classNames([styles["alert"], props.tone === "error" ? styles["error"] : undefined])}
      role={props.tone === "error" ? "alert" : "status"}
    >
      {props.tone === "error" ? (
        <AlertCircleIcon class={styles["icon"]} />
      ) : (
        <InfoCircleIcon class={styles["icon"]} />
      )}
      <span class={styles["text"]}>{props.text}</span>
    </p>
  );
};
