import { createUniqueId, onMount } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { Button } from "../ui/Button.js";
import { splitAtCode } from "./confirm-text.js";
import styles from "./MenuConfirm.module.css";

import type { Component } from "solid-js";

/** Props of {@link MenuConfirm}. */
export interface MenuConfirmProps {
  /** The heading: the question. */
  readonly heading: string;
  /** The code of the training, drawn in the monospaced face inside the text (UI-33). */
  readonly code: string;
  /** The label of the filled error button that does it. */
  readonly confirmLabel: string;
  /** Called by `Back`. */
  readonly onBack: () => void;
  /** Called by the filled error button. */
  readonly onConfirm: () => void;
}

/**
 * The confirmation that replaces the rows of the menu before the device disconnects (DM-09, DM-10):
 * a heading, one sentence that names the code to come back with, the outline `Back` and a filled
 * button in the error colour. Focus starts on `Back`, the harmless choice.
 */
export const MenuConfirm: Component<MenuConfirmProps> = (props) => {
  const { t } = useTranslator();
  const headingId = createUniqueId();
  let section: HTMLElement | undefined;
  onMount(() => {
    // `Back` is the first button of the section.
    section?.querySelector("button")?.focus();
  });
  const text = (): ReturnType<typeof splitAtCode> =>
    splitAtCode(t("common.deviceHost.menu.confirmText", { code: props.code }), props.code);
  return (
    <section
      class={styles["confirm"]}
      aria-labelledby={headingId}
      ref={(element) => {
        section = element;
      }}
    >
      <h3 id={headingId} class={styles["heading"]}>
        {props.heading}
      </h3>
      <p class={styles["text"]}>
        {text().before}
        <span class={styles["code"]} data-analytics-mask="">
          {props.code}
        </span>
        {text().after}
      </p>
      <div class={styles["actions"]}>
        <Button
          variant="outline"
          tall
          label={t("common.deviceHost.menu.back")}
          onClick={props.onBack}
        />
        <button
          type="button"
          class={styles["danger"]}
          onClick={() => {
            props.onConfirm();
          }}
        >
          {props.confirmLabel}
        </button>
      </div>
    </section>
  );
};
