import { useTranslator } from "../../i18n/translator-context.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./device.module.css";

import type { Component } from "solid-js";

/** Props of {@link ProfileExplainerDialog}. */
export interface ProfileExplainerDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

/**
 * "What a setup profile is": what a setup profile is and which ones are built in (PV-08). Opened
 * from the setup step, the add-monitor sheet and the profile card; the one "Close" is the × of the
 * dialog.
 */
export const ProfileExplainerDialog: Component<ProfileExplainerDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.device.profileExplainer.title")}
      titleId="profile-explainer-title"
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
    >
      <div class={styles["explainer"]}>
        <p>{t("controlPanel.device.profileExplainer.body")}</p>
        <p class={styles["muted"]}>{t("controlPanel.device.profileExplainer.builtin")}</p>
      </div>
    </Dialog>
  );
};
