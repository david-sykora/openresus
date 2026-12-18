import { useNavigate } from "@solidjs/router";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";

import type { Component } from "solid-js";

/** Props of {@link OpenControlButton}. */
export interface OpenControlButtonProps {
  readonly sessionId: string;
}

/**
 * "Open control panel": the one `ink` button of the screen. It opens the run screen of the training
 * in the same tab.
 */
export const OpenControlButton: Component<OpenControlButtonProps> = (props) => {
  const { t } = useTranslator();
  const navigate = useNavigate();
  return (
    <Button
      variant="ink"
      block
      label={t("controlPanel.preparation.openControl")}
      onClick={() => {
        const path = `/control/${props.sessionId}`;
        window.history.pushState(window.history.state, "", path);
        navigate(path, { resolve: false });
      }}
    />
  );
};
