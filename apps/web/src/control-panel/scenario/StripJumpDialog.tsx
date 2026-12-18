import { Show } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import styles from "./strip-jump-dialog.module.css";

import type { Component } from "solid-js";

/** Props of {@link StripJumpDialog}. */
export interface StripJumpDialogProps {
  /** The title of the phase to go to; `undefined` while the dialog is closed. */
  readonly phaseTitle: string | undefined;
  /** What the phase sets (rhythm and vitals); `undefined` when the scenario file is unknown. */
  readonly sets: string | undefined;
  /** The screen reports unsent changes: the dialog says that they are discarded. */
  readonly drafts: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * "Go to the phase …?" (MX-14): the question before the scenario jumps to another phase, with what
 * the phase sets and, while unsent changes exist, that they will be discarded. Centred from 700 px,
 * a bottom sheet below it; Escape and "Cancel" cancel and focus returns to the card.
 */
export const StripJumpDialog: Component<StripJumpDialogProps> = (props) => {
  const { t } = useTranslator();
  return (
    <Dialog
      open={props.phaseTitle !== undefined}
      presentation="adaptive"
      title={t("controlPanel.scenario.view.jumpTitle", { title: props.phaseTitle ?? "" })}
      titleId="scenario-strip-jump-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onCancel}
    >
      <p class={styles["lead"]}>{t("controlPanel.scenario.view.jumpBody")}</p>
      <Show when={props.sets}>
        {(sets) => (
          <div class={styles["sets"]}>
            <p class={styles["setsCaption"]}>{t("controlPanel.scenario.strip.jump.sets")}</p>
            <p class={styles["setsText"]}>{sets()}</p>
          </div>
        )}
      </Show>
      <Show when={props.drafts}>
        <p class={styles["drafts"]} role="note">
          {t("controlPanel.scenario.strip.jump.drafts")}
        </p>
      </Show>
      <div class={styles["actions"]}>
        <Button
          variant="secondary"
          label={t("controlPanel.scenario.view.cancel")}
          onClick={props.onCancel}
        />
        <Button
          variant="primary"
          label={t("controlPanel.scenario.view.jumpConfirm")}
          onClick={props.onConfirm}
        />
      </div>
    </Dialog>
  );
};
