import { createSignal } from "solid-js";

import { useTranslator } from "../i18n/translator-context.js";
import { useLandingServices } from "../services/services-context.js";
import { reportCopy } from "./copy-report.js";
import styles from "./CopyField.module.css";
import { LiveRegion } from "./LiveRegion.js";

import type { Component } from "solid-js";

/** Props of {@link CopyField}. */
export interface CopyFieldProps {
  /** Id of the read-only field. */
  readonly id: string;
  /** Visible label. It names the field. */
  readonly label: string;
  /** The text that can be copied. */
  readonly value: string;
}

/**
 * Read-only text with a copy button. The clipboard is an app service, and the
 * result is announced.
 */
export const CopyField: Component<CopyFieldProps> = (props) => {
  const { t } = useTranslator();
  const services = useLandingServices();
  const [message, setMessage] = createSignal("");
  const copy = (): void => {
    reportCopy(services.writeClipboard(props.value), {
      copied: t("controlPanel.ui.copy.copied"),
      failed: t("controlPanel.ui.copy.failed"),
      setMessage,
      logger: services.logger,
    });
  };
  return (
    <div class={styles["field"]}>
      <label class={styles["label"]} for={props.id}>
        {props.label}
      </label>
      <input id={props.id} class={styles["control"]} readOnly value={props.value} />
      <button type="button" class={styles["button"]} onClick={copy}>
        {t("controlPanel.ui.copy.action")}
      </button>
      <LiveRegion message={message()} />
    </div>
  );
};
