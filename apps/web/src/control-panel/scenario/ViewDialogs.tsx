import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./scenario-view.module.css";

import type { Component } from "solid-js";

/** Props of {@link EndDialog}. */
export interface EndDialogProps {
  readonly open: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/** "End the scenario?": the question before the instructor takes the patient over for good (SV-02). */
export const EndDialog: Component<EndDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.scenario.view.endTitle")}
      titleId="scenario-end-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onCancel}
    >
      <p>{t("controlPanel.scenario.view.endBody")}</p>
      <div class={styles["dialogActions"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.scenario.view.cancel")}
          onClick={props.onCancel}
        />
        <Button
          variant="danger"
          label={t("controlPanel.scenario.view.endConfirm")}
          onClick={props.onConfirm}
        />
      </div>
    </Dialog>
  );
};
