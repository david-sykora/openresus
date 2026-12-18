import { useTranslator } from "../../i18n/translator-context.js";
import { QrCode } from "../../ui/QrCode.js";
import styles from "./qr-figure.module.css";

import type { QrCodeSize } from "../../ui/QrCode.js";
import type { Component } from "solid-js";

/** Props of {@link QrFigure}. */
export interface QrFigureProps {
  /** The absolute link `/d/<code>` the symbol encodes. */
  readonly link: string;
  readonly size: QrCodeSize;
}

/**
 * The QR code of the participants' link with its caption "Scan it on the participants' devices.
 * They choose the model there." on a phone (SX-57). The link itself is shown under it in the link
 * row, so the symbol does not repeat it.
 */
export const QrFigure: Component<QrFigureProps> = (props) => {
  const { t } = useTranslator();
  return (
    <figure class={styles["figure"]} data-analytics-block="">
      <QrCode
        text={props.link}
        label={t("controlPanel.preparation.qrLabel")}
        showText={false}
        size={props.size}
      />
      <figcaption class={styles["caption"]}>{t("controlPanel.preparation.qrCaption")}</figcaption>
    </figure>
  );
};
