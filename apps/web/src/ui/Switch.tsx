import { Show, createUniqueId } from "solid-js";

import { classNames } from "./class-names.js";
import styles from "./Switch.module.css";

import type { Component, JSX } from "solid-js";

/** The colour of the track while the switch is on. `warn` marks a switch that needs care. */
export type SwitchTone = "ok" | "warn";

/** Props of {@link Switch}. */
export interface SwitchProps {
  /** Visible label on the left. It is also the accessible name. */
  readonly label: string;
  /** Optional second line under the label; it describes the switch. */
  readonly hint?: string;
  /** Colours the hint `ok` or `warn` (the state word of a device switch); muted when omitted. */
  readonly hintTone?: SwitchTone | undefined;
  /** Icon before the label; decorative (CR-20). */
  readonly icon?: JSX.Element | undefined;
  /** Whether the switch is on. */
  readonly checked: boolean;
  /** Called with the new state. */
  readonly onChange: (checked: boolean) => void;
  /** Track colour while on; default `ok`. */
  readonly tone?: SwitchTone;
  /** Greyed and not activatable. */
  readonly disabled?: boolean;
  /**
   * A request is in flight: the switch exposes `aria-busy` and cannot be activated until it is
   * answered (MX-03).
   */
  readonly busy?: boolean;
  /**
   * Draws the label under the knob, centred and cut with an ellipsis when it is too long; the full
   * text stays the accessible name. For the sensor box of the run screen (MX-03).
   */
  readonly stacked?: boolean;
  /** Keeps the hint for assistive technology only (the description of the state, MX-03). */
  readonly hintHidden?: boolean;
}

/** A labelled on/off switch with `role="switch"` and a 52 x 30 px track. */
export const Switch: Component<SwitchProps> = (props) => {
  const id = createUniqueId();
  const hintId = `${id}-hint`;
  return (
    <div
      class={classNames([styles["row"], props.stacked === true ? styles["stacked"] : undefined])}
    >
      <Show when={props.icon}>
        {(icon) => (
          <span class={styles["icon"]} aria-hidden="true">
            {icon()}
          </span>
        )}
      </Show>
      <div class={styles["text"]}>
        <label
          class={styles["label"]}
          for={id}
          title={props.stacked === true ? props.label : undefined}
        >
          {props.label}
        </label>
        <Show when={props.hint}>
          {(hint) => (
            <span
              class={classNames([
                styles["hint"],
                props.hintHidden === true ? styles["hintHidden"] : undefined,
              ])}
              id={hintId}
              data-tone={props.hintTone}
            >
              {hint()}
            </span>
          )}
        </Show>
      </div>
      <button
        type="button"
        id={id}
        role="switch"
        class={classNames([styles["track"], props.tone === "warn" ? styles["warn"] : undefined])}
        aria-checked={props.checked}
        aria-describedby={props.hint === undefined ? undefined : hintId}
        aria-busy={props.busy === true ? true : undefined}
        disabled={props.disabled === true || props.busy === true}
        onClick={() => {
          props.onChange(!props.checked);
        }}
      >
        <span class={styles["knob"]} />
      </button>
    </div>
  );
};
