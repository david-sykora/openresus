import { Show } from "solid-js";

import type { EcgLeadsDescription } from "@openresus/device-sdk";
import type { EcgLeadSet, ElectrodeId } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { electrodeHintTextOf } from "./device-labels.js";
import styles from "./device.module.css";
import { electrodeGroupsOf, electrodeHintOf } from "./ecg-leads.js";
import { ElectrodeGrid } from "./ElectrodeGrid.js";

import type { Component } from "solid-js";

/** Props of the electrode part of the ECG dialog (EL-05, EL-07). */
export interface ElectrodePickerProps {
  readonly set: EcgLeadSet;
  /** Electrodes that are off the patient in the form. */
  readonly off: readonly ElectrodeId[];
  /** Electrode the hint line is about. */
  readonly hinted: ElectrodeId | undefined;
  /** The ECG lead description of the shown device's model. */
  readonly leadTable: EcgLeadsDescription | undefined;
  readonly disabled: boolean;
  readonly onToggle: (electrode: ElectrodeId) => void;
  readonly onHint: (electrode: ElectrodeId) => void;
}

/** Heading, limb and chest groups and the hint line, or the no-cable text (EL-05, EL-07). */
export const ElectrodePicker: Component<ElectrodePickerProps> = (props) => {
  const { t } = useTranslator();
  const groups = (): ReturnType<typeof electrodeGroupsOf> => electrodeGroupsOf(props.set);
  return (
    <Show
      when={props.set !== "none"}
      fallback={<p class={styles["muted"]}>{t("controlPanel.device.noCable")}</p>}
    >
      <div class={styles["electrodesHead"]}>
        <h3 class={styles["electrodesTitle"]}>{t("controlPanel.device.electrodes")}</h3>
        <span class={styles["muted"]}>{t("controlPanel.device.electrodesHint")}</span>
      </div>
      <ElectrodeGrid
        label={t("controlPanel.device.groupLimb")}
        electrodes={groups().limb}
        off={props.off}
        disabled={props.disabled}
        onToggle={props.onToggle}
        onHint={props.onHint}
      />
      <Show when={groups().chest.length > 0}>
        <ElectrodeGrid
          label={t("controlPanel.device.groupChest")}
          electrodes={groups().chest}
          off={props.off}
          disabled={props.disabled}
          onToggle={props.onToggle}
          onHint={props.onHint}
        />
      </Show>
      <p class={styles["electrodeHint"]} aria-live="polite">
        {electrodeHintTextOf(
          t,
          electrodeHintOf(props.hinted, props.set, props.leadTable),
          props.hinted,
        )}
      </p>
    </Show>
  );
};
