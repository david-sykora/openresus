import { useTranslator } from "../../i18n/translator-context.js";
import { AboutDialog } from "../AboutDialog.js";
import { Dialog, Sheet } from "../Dialog.js";

import type { Component } from "solid-js";

/** Props of the live, closed-by-default overlays. */
export interface LiveOverlayProps {
  /** Whether the dialog is open. */
  readonly dialogOpen: boolean;
  /** Whether the sheet is open. */
  readonly sheetOpen: boolean;
  /** Whether the about dialog is open. */
  readonly aboutOpen: boolean;
  /** Closes the dialog. */
  readonly closeDialog: () => void;
  /** Closes the sheet. */
  readonly closeSheet: () => void;
  /** Closes the about dialog. */
  readonly closeAbout: () => void;
}

/** The modal overlays. They start closed so a screenshot shows the page. */
export const LiveOverlays: Component<LiveOverlayProps> = (props) => {
  const { t } = useTranslator();
  return (
    <>
      <Dialog
        open={props.dialogOpen}
        onClose={props.closeDialog}
        title={t("controlPanel.ui.gallery.dialog")}
        titleId="gallery-dialog-title"
        closeLabel={t("controlPanel.ui.gallery.close")}
      >
        <p>{t("controlPanel.ui.gallery.dialogBody")}</p>
      </Dialog>
      <Sheet
        open={props.sheetOpen}
        onClose={props.closeSheet}
        title={t("controlPanel.ui.gallery.sheet")}
        titleId="gallery-sheet-title"
        closeLabel={t("controlPanel.ui.gallery.close")}
      >
        <p>{t("controlPanel.ui.gallery.sheetBody")}</p>
      </Sheet>
      <AboutDialog open={props.aboutOpen} onClose={props.closeAbout} />
    </>
  );
};
