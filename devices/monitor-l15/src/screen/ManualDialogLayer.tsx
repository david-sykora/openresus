import { Match, Switch } from "solid-js";

import { PASSCODE_DIGITS } from "../machine/index.js";
import { MANUAL_CONFIRM_PLACEMENT } from "./panel-layout.js";
import { ConfirmDialog } from "./panels/ConfirmDialog.js";
import { PasscodeEntry } from "./panels/PasscodeEntry.js";
import { useScreen } from "./screen-context.js";

import type { ConfirmDialogState, PasscodeDialogState } from "../machine/index.js";
import type { Component } from "solid-js";

/** The four digits of the passcode box: the active one shows its value, the others `0`; the accepted ones are drawn as dots. */
function passcodeDigits(dialog: PasscodeDialogState): readonly string[] {
  return Array.from({ length: PASSCODE_DIGITS }, (_, index) =>
    index === dialog.accepted.length ? String(dialog.digit) : "0",
  );
}

/** Props of the views of the two dialogs. */
interface DialogViewProps<TDialog> {
  readonly dialog: TDialog;
}

/** The confirmation `Enter Manual Mode?` (SC-035). */
const ConfirmView: Component<DialogViewProps<ConfirmDialogState>> = (props) => {
  const screen = useScreen();
  return (
    <ConfirmDialog
      title={screen.i18n.t("device.monitorL15.msg.titleManualMode")}
      lines={[screen.i18n.t("device.monitorL15.msg.enterManualMode")]}
      yes={screen.i18n.t("device.monitorL15.screen.confirm.yes")}
      no={screen.i18n.t("device.monitorL15.screen.confirm.no")}
      selected={props.dialog.selected}
      footer={screen.i18n.t("device.monitorL15.screen.confirm.footer")}
      placement={{ textClass: "panelLine", ...MANUAL_CONFIRM_PLACEMENT }}
    />
  );
};

/** The passcode entry (SC-036) and, after a wrong code, with its message (SC-037). */
const PasscodeView: Component<DialogViewProps<PasscodeDialogState>> = (props) => {
  const screen = useScreen();
  return (
    <PasscodeEntry
      title={screen.i18n.t("device.monitorL15.msg.titleManualMode")}
      prompt={screen.i18n.t("device.monitorL15.screen.passcode.prompt")}
      digits={passcodeDigits(props.dialog)}
      active={props.dialog.accepted.length}
      accepted={props.dialog.accepted.length}
      message={
        props.dialog.incorrect
          ? screen.i18n.t("device.monitorL15.msg.passcodeIncorrect")
          : undefined
      }
    />
  );
};

/**
 * The dialog of the Manual access over the AED panel and the home screen (layer 3 of "Panel
 * resolution", SC-035 to SC-037): under an open menu, which is drawn after it.
 */
export const ManualDialogLayer: Component = () => {
  const screen = useScreen();
  const confirm = (): ConfirmDialogState | undefined => {
    const { dialog } = screen.snapshot().context.therapy;
    return dialog?.kind === "confirm" ? dialog : undefined;
  };
  const passcode = (): PasscodeDialogState | undefined => {
    const { dialog } = screen.snapshot().context.therapy;
    return dialog?.kind === "passcode" ? dialog : undefined;
  };
  return (
    <Switch>
      <Match when={confirm()}>{(dialog) => <ConfirmView dialog={dialog()} />}</Match>
      <Match when={passcode()}>{(dialog) => <PasscodeView dialog={dialog()} />}</Match>
    </Switch>
  );
};
