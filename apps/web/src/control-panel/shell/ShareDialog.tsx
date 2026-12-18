import { useTranslator } from "../../i18n/translator-context.js";
import { CopyField } from "../../ui/CopyField.js";
import { Dialog } from "../../ui/Dialog.js";
import { QrFigure } from "../preparation/QrFigure.js";
import styles from "./more-menu.module.css";

import type { Component } from "solid-js";

/** Props of {@link ShareDialog}. */
export interface ShareDialogProps {
  readonly open: boolean;
  /** The training code. */
  readonly code: string;
  readonly onClose: () => void;
}

/**
 * The dialog "Connection QR" (MX-73): the training code, the QR code of the link of the device page
 * and the link itself, all without the instructor token. The "More" menu and the code chip of the
 * header open it.
 */
export const ShareDialog: Component<ShareDialogProps> = (props) => {
  const { t } = useTranslator();
  const link = (): string => `${window.location.origin}/d/${props.code}`;
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.shell.shareTitle")}
      titleId="control-share-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <p class={styles["code"]} data-analytics-mask="">
        {props.code}
      </p>
      <QrFigure link={link()} size="default" />
      <CopyField
        id="control-device-link"
        label={t("controlPanel.shell.deviceLink")}
        value={link()}
      />
    </Dialog>
  );
};
