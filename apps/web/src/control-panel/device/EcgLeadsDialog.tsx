import { Show } from "solid-js";

import type { EcgLeadsDescription } from "@openresus/device-sdk";
import type { EcgLeads } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { Button } from "../../ui/Button.js";
import { Dialog } from "../../ui/Dialog.js";
import { CableChoice } from "./CableChoice.js";
import styles from "./device.module.css";
import { ecgLeadsEqual } from "./ecg-leads.js";
import { ElectrodePicker } from "./ElectrodePicker.js";
import { createEcgForm } from "./use-ecg-form.js";

import type { Component } from "solid-js";

/** Props of the ECG leads dialog (EL-03..EL-09, MX-64). */
export interface EcgLeadsDialogProps {
  readonly open: boolean;
  /** What is attached now: "Apply" is enabled only when the form differs from it. */
  readonly current: EcgLeads;
  /** What the form starts from when the dialog opens; the cable now, or the preselected cable of the switch (MX-63). */
  readonly seed: EcgLeads;
  /** The ECG lead description of the shown device's model, which explains the leads of an electrode. */
  readonly leadTable: EcgLeadsDescription | undefined;
  /** Not joined: every control is disabled. */
  readonly disabled: boolean;
  /** Another command is in flight: "Apply" is disabled. */
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onApply: (value: EcgLeads) => void;
}

/**
 * Cable picker, electrode tiles, hint line and the apply row (EL-03..EL-09, MX-64): "Connect all"
 * at the left, "Cancel" (nothing is sent) and the primary "Apply" at the right.
 */
export const EcgLeadsDialog: Component<EcgLeadsDialogProps> = (props) => {
  const { t } = useTranslator();
  const form = createEcgForm({
    open: () => props.open,
    seed: () => props.seed,
  });
  return (
    <Dialog
      open={props.open}
      title={t("controlPanel.device.ecgTitle")}
      titleId="device-ecg-title"
      closeLabel={t("controlPanel.device.close")}
      onClose={props.onClose}
      sizeClass={styles["ecgDialog"]}
    >
      <CableChoice value={form.set()} disabled={props.disabled} onChoose={form.chooseCable} />
      <ElectrodePicker
        set={form.set()}
        off={form.off()}
        hinted={form.hinted()}
        leadTable={props.leadTable}
        disabled={props.disabled}
        onToggle={form.toggle}
        onHint={form.hint}
      />
      <div class={styles["dialogActions"]}>
        <Show when={form.set() !== "none"} fallback={<span />}>
          <Button
            label={t("controlPanel.device.connectAll")}
            variant="quiet"
            disabled={props.disabled || form.off().length === 0}
            onClick={form.connectAll}
          />
        </Show>
        <div class={styles["dialogButtons"]}>
          <Button
            label={t("controlPanel.device.cancel")}
            variant="outline"
            onClick={props.onClose}
          />
          <Button
            label={t("controlPanel.device.apply")}
            variant="primary"
            disabled={props.disabled || props.busy || ecgLeadsEqual(form.value(), props.current)}
            onClick={() => {
              props.onApply(form.value());
              props.onClose();
            }}
          />
        </div>
      </div>
    </Dialog>
  );
};
