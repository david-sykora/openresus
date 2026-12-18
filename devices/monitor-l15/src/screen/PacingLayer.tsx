import { Show, createMemo } from "solid-js";

import { selectPacingDialog } from "../machine/index.js";
import { pacerCurrentField, pacerModeText, pacerRateField } from "./pacer-text.js";
import { PacingPanel } from "./panels/PacingPanel.js";
import { useScreen } from "./screen-context.js";

import type { PacingDialogView } from "../machine/index.js";
import type { Component } from "solid-js";

/** Props of {@link PacingDialog}. */
interface PacingDialogProps {
  readonly dialog: PacingDialogView;
}

/** The pacing dialog of one state of the machine: the header fields, the label and the value of the parameter. */
const PacingDialog: Component<PacingDialogProps> = (props) => {
  const screen = useScreen();
  const isRate = (): boolean => props.dialog.label === "rate";
  return (
    <PacingPanel
      mode={pacerModeText(screen.i18n, props.dialog.mode)}
      rate={pacerRateField(screen.i18n, props.dialog.rateBpm, props.dialog.paused)}
      current={pacerCurrentField(screen.i18n, props.dialog.currentMa)}
      label={
        isRate()
          ? screen.i18n.t("device.monitorL15.screen.pacing.rateLabel")
          : screen.i18n.t("device.monitorL15.screen.pacing.currentLabel")
      }
      value={
        isRate()
          ? pacerRateField(screen.i18n, props.dialog.rateBpm, false)
          : pacerCurrentField(screen.i18n, props.dialog.currentMa)
      }
    />
  );
};

/**
 * The pacing dialog over the lower channels (layer 3 of "Panel resolution", SC-050 to SC-052). It is
 * drawn before the message area, which is on top where the two overlap (L15-PAC-026).
 */
export const PacingLayer: Component = () => {
  const screen = useScreen();
  const dialog = createMemo(() => selectPacingDialog(screen.snapshot()));
  return <Show when={dialog()}>{(current) => <PacingDialog dialog={current()} />}</Show>;
};
