import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./switch-mode-dialog.module.css";

import type { Component } from "solid-js";

/** Props of {@link SwitchModeDialog}. */
export interface SwitchModeDialogProps {
  readonly open: boolean;
  /** The number of changed channels, for the sentence (MX-58). */
  readonly count: number;
  /** "Send" is off while the panel is not joined or a send is in flight. */
  readonly sendDisabled: boolean;
  readonly onSend: () => void;
  readonly onDiscard: () => void;
  readonly onCancel: () => void;
}

/**
 * "You have unsent changes" (MX-58): the question before the mode goes back to "Immediate" while
 * drafts exist. "Send" sends and then switches, "Discard" removes the drafts and then switches,
 * "Cancel" (also Escape and ×) keeps "Prepare and send". Centred from 700 px, a bottom sheet below
 * it.
 */
export const SwitchModeDialog: Component<SwitchModeDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      presentation="adaptive"
      title={t("controlPanel.patient.switchTitle")}
      titleId="patient-switch-mode-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onCancel}
    >
      <p class={styles["lead"]}>
        {t("controlPanel.patient.draftsCount", { count: props.count })}
        {" · "}
        {t("controlPanel.patient.switchQuestion")}
      </p>
      <div class={styles["actions"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.patient.switchCancel")}
          onClick={props.onCancel}
        />
        <Button
          variant="secondary"
          label={t("controlPanel.patient.switchDiscard")}
          onClick={props.onDiscard}
        />
        <Button
          variant="primary"
          label={t("controlPanel.patient.draftsSend")}
          disabled={props.sendDisabled}
          onClick={props.onSend}
        />
      </div>
    </Dialog>
  );
};
