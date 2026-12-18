import { Show } from "solid-js";

import type { DeviceId } from "@openresus/protocol";

import { useTranslator } from "../../../i18n/translator-context.js";
import { Button } from "../../../ui/Button.js";
import { Dialog } from "../../../ui/Dialog.js";
import { SegmentedControl } from "../../../ui/SegmentedControl.js";
import { modelCapabilities } from "../../shell/session-capabilities.js";
import styles from "./sensors.module.css";

import type { Component } from "solid-js";

/** Props of {@link PadsDialog}. */
export interface PadsDialogProps {
  readonly open: boolean;
  /** The model of the controlled monitor: only a model with a therapy cable shows the control (NT-05). */
  readonly model: DeviceId | undefined;
  /** `ok`, `faulty`, or empty while the conditions are not known. */
  readonly cable: string;
  /** Not joined or another command in flight. */
  readonly disabled: boolean;
  readonly onClose: () => void;
  readonly onCable: (connected: boolean) => void;
}

/**
 * "Defibrillation pads" (MX-66): the therapy cable of the controlled monitor, Connected / Faulty,
 * only for a model that has one (NT-05), the line that says what the switch means and "Done".
 */
export const PadsDialog: Component<PadsDialogProps> = (props) => {
  const { t } = useTranslator();
  const hasCable = (): boolean => modelCapabilities(props.model).therapyCable;
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.device.padsDialog.title")}
      titleId="device-pads-title"
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
    >
      <div class={styles["dialogBody"]}>
        <Show when={hasCable()}>
          <SegmentedControl
            label={t("controlPanel.device.therapyCable")}
            value={props.cable}
            disabled={props.disabled}
            options={[
              { value: "ok", label: t("controlPanel.device.therapyOk") },
              { value: "faulty", label: t("controlPanel.device.therapyFaulty") },
            ]}
            onChange={(value) => {
              props.onCable(value === "ok");
            }}
          />
        </Show>
        <p class={styles["dialogHint"]}>
          {hasCable()
            ? `${t("controlPanel.device.padsDialog.hint")} ${t("controlPanel.device.padsDialog.cableHint")}`
            : t("controlPanel.device.padsDialog.hint")}
        </p>
        <div class={styles["dialogActions"]}>
          <Button label={t("controlPanel.device.done")} variant="primary" onClick={props.onClose} />
        </div>
      </div>
    </Dialog>
  );
};
