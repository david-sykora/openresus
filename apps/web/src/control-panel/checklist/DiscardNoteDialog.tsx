import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./checklist.module.css";

import type { NoteGuard } from "./use-note-guard.js";
import type { Component } from "solid-js";

/** Props of {@link DiscardNoteDialog}. */
export interface DiscardNoteDialogProps {
  readonly guard: NoteGuard;
  /** Id of the heading; unique when the Scenario and the Debriefing panes are both on the page. */
  readonly titleId?: string;
}

/** "Discard changes?": the question before a navigation throws away an unsaved note. */
export const DiscardNoteDialog: Component<DiscardNoteDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.guard.asking()}
      title={t("controlPanel.checklist.discard.title")}
      titleId={props.titleId ?? "check-discard-title"}
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.guard.keep}
    >
      <p>{t("controlPanel.checklist.discard.body")}</p>
      <div class={styles["dialogActions"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.checklist.discard.keep")}
          onClick={props.guard.keep}
        />
        <Button
          variant="danger"
          label={t("controlPanel.checklist.discard.discard")}
          onClick={props.guard.discard}
        />
      </div>
    </Dialog>
  );
};
