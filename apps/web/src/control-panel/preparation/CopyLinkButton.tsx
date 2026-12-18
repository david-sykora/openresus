import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { classNames } from "../../ui/class-names.js";
import styles from "./copy-link-button.module.css";

import type { Component, JSX } from "solid-js";

/** Props of {@link CopyLinkButton}. */
export interface CopyLinkButtonProps {
  /** The text was copied a moment ago: the label and the accessible name say so. */
  readonly copied: boolean;
  readonly onCopy: () => void;
  /**
   * The label while nothing was copied; "Copy" when absent, "Copy link" on the page More (SX-77). A
   * button with a label of its own is as wide as the longer of its two labels.
   */
  readonly label?: string | undefined;
  /** An icon before the label, for the link row of the device section (SX-58) and of More (SX-77). */
  readonly icon?: JSX.Element;
}

/**
 * "Copy" beside the link field (SX-06): while `copied` its label and accessible name are "Copied".
 * The button keeps one width for both labels, so the row does not move: a button with the default
 * label has a fixed width, one with a label of its own (`label`) takes the width of the longer of
 * the two texts through two invisible copies of them, in every language (SX-77).
 */
export const CopyLinkButton: Component<CopyLinkButtonProps> = (props) => {
  const { t } = useTranslator();
  const idle = (): string => props.label ?? t("controlPanel.ui.copy.action");
  const copiedText = (): string => t("controlPanel.ui.copy.copied");
  return (
    <div
      class={classNames([
        styles["copy"],
        props.label === undefined ? undefined : styles["sized"],
        props.icon === undefined ? undefined : styles["withIcon"],
      ])}
    >
      <Button
        variant="outline"
        block
        leadingIcon={props.icon}
        label={props.copied ? copiedText() : idle()}
        onClick={props.onCopy}
      />
      <Show when={props.label}>
        <span class={styles["sizer"]} aria-hidden="true">
          {idle()}
        </span>
        <span class={styles["sizer"]} aria-hidden="true">
          {copiedText()}
        </span>
      </Show>
    </div>
  );
};
