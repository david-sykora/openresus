import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import styles from "./end-actions.module.css";
import { useLinkReason } from "./link-reason.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { EndKind } from "./EndDialogs.js";
import type { Component } from "solid-js";

/** Props of {@link EndActions}. */
export interface EndActionsProps {
  readonly client: InstructorSessionClient;
  /** Opens the confirmation of an end action. */
  readonly onChoose: (kind: EndKind) => void;
}

/**
 * "End training…" (SX-80) as a 48 px outline button, and, while the run is going, "End run" above
 * it as the menu of the run screen offers it: both only open their confirmation. They fill the
 * column of a phone and have the width of their label from `--split`. They are disabled while the
 * panel reconnects, with the banner as their description (SX-14).
 */
export const EndActions: Component<EndActionsProps> = (props) => {
  const { t } = useTranslator();
  const linkReason = useLinkReason();
  const running = (): boolean => props.client.sessionState()?.run.phase === "running";
  const sendable = (): boolean => props.client.state() === "joined";
  return (
    <div class={styles["ending"]}>
      <Show when={running()}>
        <Button
          variant="outline"
          tall
          label={t("controlPanel.shell.endRun")}
          disabled={!sendable()}
          describedBy={linkReason()}
          onClick={() => {
            props.onChoose("endRun");
          }}
        />
      </Show>
      <Button
        variant="outline"
        tall
        label={t("controlPanel.preparation.endTraining")}
        disabled={!sendable()}
        describedBy={linkReason()}
        onClick={() => {
          props.onChoose("endSession");
        }}
      />
    </div>
  );
};
