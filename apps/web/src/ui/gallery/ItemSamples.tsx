import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../Button.js";
import { IconButton } from "../IconButton.js";
import { ItemCard } from "../ItemCard.js";
import { StatusBadge } from "../StatusBadge.js";
import styles from "./Gallery.module.css";

import type { Component } from "solid-js";

/** The card of a repeated item in its looks: chosen, plain and an empty slot, with the icon button (PV-04, PV-07). */
export const ItemSamples: Component = () => {
  const { t } = useTranslator();
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.items")}</h2>
      <div class={styles["items"]}>
        <ItemCard selected label={t("controlPanel.ui.gallery.itemChosen")}>
          <span class={styles["itemName"]}>{t("controlPanel.ui.gallery.itemChosen")}</span>
          <StatusBadge tone="selected" label={t("controlPanel.ui.gallery.itemSelected")} />
          <IconButton label={t("controlPanel.ui.gallery.itemSettings")} onClick={() => undefined}>
            {"⚙"}
          </IconButton>
        </ItemCard>
        <ItemCard label={t("controlPanel.ui.gallery.itemPlain")}>
          <span class={styles["itemName"]}>{t("controlPanel.ui.gallery.itemPlain")}</span>
          <StatusBadge tone="neutral" label={t("controlPanel.ui.gallery.itemOff")} />
          <Button variant="secondary" label={t("controlPanel.ui.gallery.itemControl")} />
        </ItemCard>
        <ItemCard dashed label={t("controlPanel.ui.gallery.itemEmpty")}>
          <span class={styles["itemName"]}>{t("controlPanel.ui.gallery.itemEmpty")}</span>
          <StatusBadge tone="warn" label={t("controlPanel.ui.gallery.itemWaiting")} />
        </ItemCard>
      </div>
    </section>
  );
};
