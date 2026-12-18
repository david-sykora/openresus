import { createEffect } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { AppHeader } from "../AppHeader.js";
import { LanguageSwitch } from "../LanguageSwitch.js";
import { Toast } from "../LiveRegion.js";
import { ThemeToggle } from "../ThemeToggle.js";
import { ButtonSamples } from "./ButtonSamples.js";
import { DesignSamples } from "./DesignSamples.js";
import { FieldSamples } from "./FieldSamples.js";
import styles from "./Gallery.module.css";
import { InfoSamples } from "./InfoSamples.js";
import { ItemSamples } from "./ItemSamples.js";
import { OverlaySamples } from "./OverlaySamples.js";
import { PaperSamples } from "./PaperSamples.js";
import { RunSamples } from "./RunSamples.js";
import { StatusSamples } from "./StatusSamples.js";
import { TokenSamples } from "./TokenSamples.js";

import type { Component } from "solid-js";

/**
 * The developer gallery. It is not linked from the landing page. Its header is the plain
 * header of the paper pages with the globe language select and the icon theme button (LK-05, LK-10).
 */
export const Gallery: Component = () => {
  const { t } = useTranslator();
  createEffect(() => {
    document.title = t("controlPanel.ui.gallery.title");
  });
  return (
    <div class={styles["page"]}>
      <div class={styles["top"]}>
        <AppHeader
          width="full"
          variant="plain"
          home={{ href: "/", label: t("common.app.name") }}
          trailing={
            <>
              <LanguageSwitch variant="globe" />
              <ThemeToggle variant="icon" />
            </>
          }
        />
      </div>
      <main class={styles["main"]}>
        <h1 class={styles["title"]}>{t("controlPanel.ui.gallery.title")}</h1>
        <TokenSamples />
        <DesignSamples />
        <ItemSamples />
        <ButtonSamples />
        <FieldSamples />
        <StatusSamples />
        <InfoSamples />
        <OverlaySamples />
        <PaperSamples />
        <RunSamples />
        <div class={styles["chrome"]}>
          <Toast message={t("controlPanel.ui.gallery.toast")} />
          <footer class={styles["bar"]}>{t("controlPanel.ui.gallery.bar")}</footer>
        </div>
      </main>
    </div>
  );
};
