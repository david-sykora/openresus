import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../Button.js";
import { DialogPreview } from "../Dialog.js";
import { MenuButton } from "../MenuButton.js";
import styles from "./Gallery.module.css";
import { LiveOverlays } from "./LiveOverlays.js";

import type { Component } from "solid-js";

/** Setters that open each overlay. */
interface OpenSetters {
  /** Opens the dialog. */
  readonly openDialog: () => void;
  /** Opens the sheet. */
  readonly openSheet: () => void;
  /** Opens the about dialog. */
  readonly openAbout: () => void;
}

const OpenRow: Component<OpenSetters> = (props) => {
  const { t } = useTranslator();
  return (
    <div class={styles["row"]}>
      <Button
        variant="secondary"
        label={t("controlPanel.ui.gallery.openDialog")}
        onClick={props.openDialog}
      />
      <Button
        variant="secondary"
        label={t("controlPanel.ui.gallery.openSheet")}
        onClick={props.openSheet}
      />
      <Button
        variant="secondary"
        label={t("controlPanel.ui.gallery.about")}
        onClick={props.openAbout}
      />
    </div>
  );
};

const GalleryMenu: Component = () => {
  const { t } = useTranslator();
  const ignore = (): void => {
    // The sample actions only close the menu. They do not change a session.
  };
  return (
    <MenuButton
      label={t("controlPanel.ui.gallery.menu")}
      menuId="gallery-menu"
      actions={[
        { id: "rename", label: t("controlPanel.ui.gallery.menuRename"), onSelect: ignore },
        {
          id: "end",
          label: t("controlPanel.ui.gallery.menuEnd"),
          tone: "danger",
          separatorBefore: true,
          onSelect: ignore,
        },
      ]}
    />
  );
};

/** Closed overlays plus in-flow samples, so the baseline is not covered by a modal. */
export const OverlaySamples: Component = () => {
  const { t } = useTranslator();
  const [dialogOpen, setDialogOpen] = createSignal(false);
  const [sheetOpen, setSheetOpen] = createSignal(false);
  const [aboutOpen, setAboutOpen] = createSignal(false);
  return (
    <section class={styles["section"]}>
      <h2 class={styles["heading"]}>{t("controlPanel.ui.gallery.overlays")}</h2>
      <OpenRow
        openDialog={() => {
          setDialogOpen(true);
        }}
        openSheet={() => {
          setSheetOpen(true);
        }}
        openAbout={() => {
          setAboutOpen(true);
        }}
      />
      <DialogPreview title={t("controlPanel.ui.gallery.dialog")}>
        <p>{t("controlPanel.ui.gallery.dialogBody")}</p>
      </DialogPreview>
      <GalleryMenu />
      <LiveOverlays
        dialogOpen={dialogOpen()}
        sheetOpen={sheetOpen()}
        aboutOpen={aboutOpen()}
        closeDialog={() => {
          setDialogOpen(false);
        }}
        closeSheet={() => {
          setSheetOpen(false);
        }}
        closeAbout={() => {
          setAboutOpen(false);
        }}
      />
    </section>
  );
};
