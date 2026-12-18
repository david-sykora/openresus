import { useTranslator } from "../i18n/translator-context.js";
import { useLandingServices } from "../services/services-context.js";
import { Button } from "./Button.js";
import { reportCopy } from "./copy-report.js";

import type { ButtonVariant } from "./Button.js";
import type { Component } from "solid-js";

/** Props of {@link CopyButton}. */
export interface CopyButtonProps {
  /** Visible label. It is also the accessible name. */
  readonly label: string;
  /** The text written to the clipboard. */
  readonly value: string;
  readonly variant: ButtonVariant;
  /**
   * Receives "Copied" or "Could not copy". The caller shows it in a live
   * region, so several buttons can share one.
   */
  readonly onMessage: (message: string) => void;
}

/** A button that copies a text shown elsewhere on the screen. */
export const CopyButton: Component<CopyButtonProps> = (props) => {
  const { t } = useTranslator();
  const services = useLandingServices();
  const copy = (): void => {
    props.onMessage("");
    reportCopy(services.writeClipboard(props.value), {
      copied: t("controlPanel.ui.copy.copied"),
      failed: t("controlPanel.ui.copy.failed"),
      setMessage: props.onMessage,
      logger: services.logger,
    });
  };
  return <Button label={props.label} variant={props.variant} onClick={copy} />;
};
