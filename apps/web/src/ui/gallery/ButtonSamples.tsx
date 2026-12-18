import { catalogues, createTranslator } from "@openresus/i18n";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../Button.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

const specimen = createTranslator({ locale: "cs", catalogues }).t(
  "controlPanel.ui.gallery.specimen",
);

/** Every button variant and the states the gallery has to show. */
export const ButtonSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.buttons")}</h2>
      <div class={styles["row"]}>
        <Button variant="primary" label={t("controlPanel.ui.gallery.primary")} />
        <Button variant="secondary" label={t("controlPanel.ui.gallery.secondary")} />
        <Button variant="quiet" label={t("controlPanel.ui.gallery.quiet")} />
        <Button variant="danger" label={t("controlPanel.ui.gallery.danger")} />
      </div>
      <div class={styles["row"]}>
        <Button variant="primary" label={t("controlPanel.ui.gallery.focus")} sample="focus" />
        <Button variant="primary" label={t("controlPanel.ui.gallery.pressed")} sample="pressed" />
        <Button variant="primary" label={t("controlPanel.ui.gallery.disabled")} disabled />
        <Button variant="primary" label={t("controlPanel.ui.gallery.error")} invalid />
        <Button variant="quiet" label={specimen} />
        <Button variant="secondary" compact label={t("controlPanel.ui.gallery.compact")} />
      </div>
    </section>
  );
};
