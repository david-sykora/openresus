import { createEffect, untrack } from "solid-js";

import { createPendingToggle } from "../pending-toggle.js";
import styles from "./desk-advanced.module.css";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { Component } from "solid-js";

/** Props of {@link DeskCheckbox}. */
export interface DeskCheckboxProps {
  /** Visible label and accessible name. */
  readonly label: string;
  /** The value the session confirms (the snapshot). */
  readonly confirmed: boolean;
  readonly disabled: boolean;
  readonly client: InstructorSessionClient;
  /** Sends the wanted value; resolves to whether the session accepted it. */
  readonly send: (wanted: boolean) => Promise<boolean>;
  readonly onRefusal: () => void;
}

/**
 * A checkbox of "Advanced" with the pending state of the switches: it shows the wanted value at
 * once, keeps it until the session has acknowledged it and a newer snapshot arrived (or 3 s
 * passed), and returns to the snapshot when the session refuses.
 */
export const DeskCheckbox: Component<DeskCheckboxProps> = (props) => {
  const toggle = untrack(() =>
    createPendingToggle({
      clock: props.client.clock,
      snapshotSeq: () => props.client.snapshot()?.seq ?? 0,
      send: (wanted) => props.send(wanted),
      onRefusal: () => {
        props.onRefusal();
      },
    }),
  );
  createEffect(() => {
    toggle.onSnapshotSeq(props.client.snapshot()?.seq ?? 0);
  });
  const shown = (): boolean => toggle.wanted() ?? props.confirmed;
  return (
    <label class={styles["checkbox"]}>
      <input
        type="checkbox"
        checked={shown()}
        disabled={props.disabled}
        onChange={() => {
          if (!props.disabled) {
            toggle.press(props.confirmed);
          }
        }}
      />
      <span>{props.label}</span>
    </label>
  );
};
