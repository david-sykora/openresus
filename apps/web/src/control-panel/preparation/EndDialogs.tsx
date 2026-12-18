import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";

import type { Component } from "solid-js";

/** Which end action a dialog confirms. */
export type EndKind = "endRun" | "endSession";

/** Props of {@link EndDialog}. */
export interface EndDialogProps {
  /** The action to confirm; `undefined` while no dialog is open. */
  readonly kind: EndKind | undefined;
  readonly onClose: () => void;
  readonly onConfirm: (kind: EndKind) => void;
}

/**
 * The confirmation of "End run" and "End training": the title and the body of the action,
 * and "End". The command is sent by the owner; the dialog only asks.
 */
export const EndDialog: Component<EndDialogProps> = (props) => {
  const { t } = useTranslator();
  const running = (): boolean => props.kind === "endRun";
  return (
    <Dialog
      open={props.kind !== undefined}
      title={
        running() ? t("controlPanel.shell.endRunTitle") : t("controlPanel.shell.endSessionTitle")
      }
      titleId="setup-end-title"
      closeLabel={t("controlPanel.shell.close")}
      onClose={props.onClose}
    >
      <p>
        {running() ? t("controlPanel.shell.endRunBody") : t("controlPanel.shell.endSessionBody")}
      </p>
      <Button
        variant="danger"
        label={t("controlPanel.shell.confirm")}
        onClick={() => {
          if (props.kind !== undefined) {
            props.onConfirm(props.kind);
          }
        }}
      />
    </Dialog>
  );
};
