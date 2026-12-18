import type { ElectrodeId } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import styles from "./device.module.css";
import { electrodeLabelOf } from "./ecg-leads.js";

import type { Component } from "solid-js";

/** Props of one electrode toggle tile (EL-04, EL-06). */
export interface ElectrodeTileProps {
  readonly electrode: ElectrodeId;
  /** The electrode is on the patient. */
  readonly connected: boolean;
  readonly disabled: boolean;
  readonly onToggle: () => void;
  /** The electrode took focus, was hovered or pressed (EL-07). */
  readonly onHint: () => void;
}

/** Toggle tile of one electrode: colour dot, name, state word (EL-04, EL-06). */
export const ElectrodeTile: Component<ElectrodeTileProps> = (props) => {
  const { t } = useTranslator();
  const stateWord = (): string =>
    props.connected
      ? t("controlPanel.device.electrodeOn")
      : t("controlPanel.device.electrodeOffState");
  return (
    <button
      type="button"
      class={styles["electrodeTile"]}
      aria-pressed={props.connected}
      aria-label={`${electrodeLabelOf(props.electrode)} ${stateWord()}`}
      disabled={props.disabled}
      onClick={() => {
        props.onHint();
        props.onToggle();
      }}
      onFocus={() => {
        props.onHint();
      }}
      onMouseEnter={() => {
        props.onHint();
      }}
    >
      <span class={styles["electrodeName"]} aria-hidden="true">
        <span class={styles["electrodeDot"]} data-electrode={props.electrode} />
        <span>{electrodeLabelOf(props.electrode)}</span>
      </span>
      <span class={styles["electrodeState"]} aria-hidden="true">
        {stateWord()}
      </span>
    </button>
  );
};
