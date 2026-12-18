import { For } from "solid-js";

import type { ElectrodeId } from "@openresus/protocol";

import styles from "./device.module.css";
import { ElectrodeTile } from "./ElectrodeTile.js";

import type { Component } from "solid-js";

/** Props of a labelled group of electrode tiles (EL-05). */
export interface ElectrodeGridProps {
  readonly label: string;
  readonly electrodes: readonly ElectrodeId[];
  /** Electrodes that are off the patient in the form. */
  readonly off: readonly ElectrodeId[];
  readonly disabled: boolean;
  readonly onToggle: (electrode: ElectrodeId) => void;
  readonly onHint: (electrode: ElectrodeId) => void;
}

/** A group label and its grid of electrode tiles (EL-05). */
export const ElectrodeGrid: Component<ElectrodeGridProps> = (props) => {
  return (
    <div class={styles["electrodeGroup"]} role="group" aria-label={props.label}>
      <p class={styles["groupLabel"]} aria-hidden="true">
        {props.label}
      </p>
      <div class={styles["electrodeGrid"]}>
        <For each={props.electrodes}>
          {(electrode) => (
            <ElectrodeTile
              electrode={electrode}
              connected={!props.off.includes(electrode)}
              disabled={props.disabled}
              onToggle={() => {
                props.onToggle(electrode);
              }}
              onHint={() => {
                props.onHint(electrode);
              }}
            />
          )}
        </For>
      </div>
    </div>
  );
};
