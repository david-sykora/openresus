import { useTranslator } from "../../i18n/translator-context.js";
import { CopyField } from "../CopyField.js";
import { QrCode } from "../QrCode.js";
import { StatusBadge } from "../StatusBadge.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

/** Status words, the copy field and the QR symbol at its three sizes: 128, 160 and 280 px (SX-18). */
export const StatusSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.status")}</h2>
      <div class={styles["row"]}>
        <StatusBadge tone="neutral" label={t("controlPanel.ui.gallery.pending")} />
        <StatusBadge tone="ok" label={t("controlPanel.ui.gallery.met")} />
        <StatusBadge tone="warn" label={t("controlPanel.ui.gallery.caution")} />
        <StatusBadge tone="danger" label={t("controlPanel.ui.gallery.unmet")} />
      </div>
      <CopyField
        id="gallery-code"
        label={t("controlPanel.ui.gallery.copy")}
        value={t("controlPanel.ui.gallery.copyValue")}
      />
      <QrCode text={t("controlPanel.ui.gallery.qrText")} label={t("controlPanel.ui.gallery.qr")} />
      <QrCode
        text={t("controlPanel.ui.gallery.qrText")}
        label={t("controlPanel.ui.gallery.qrMedium")}
        showText={false}
        size="medium"
      />
      <QrCode
        text={t("controlPanel.ui.gallery.qrText")}
        label={t("controlPanel.ui.gallery.qrLarge")}
        showText={false}
        size="large"
      />
    </section>
  );
};
