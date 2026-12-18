import { Show, createUniqueId } from "solid-js";

import { classNames } from "../ui/class-names.js";
import styles from "./MenuRow.module.css";
import { ChevronRightIcon } from "./picker-icons.js";

import type { Component, JSX } from "solid-js";

/** How a row looks: `danger` is the row that cannot be undone with one tap (DM-05). */
export type MenuRowTone = "default" | "danger";

/** The state of a switch row: whether it is on and the word that says so (DM-06). */
export interface MenuSwitchState {
  readonly on: boolean;
  /** The visible state word, `Zapnuto` or `Vypnuto`; colour is never the only sign (UI-32). */
  readonly word: string;
}

/** Props of {@link MenuRow}. */
export interface MenuRowProps {
  /** The bold label; it is also the accessible name. */
  readonly label: string;
  /** The 22 px icon before the label (decoration). */
  readonly icon: JSX.Element;
  /** Called when the row is activated. */
  readonly onActivate: () => void;
  /** Draws a chevron at the end: the row opens something. */
  readonly chevron?: boolean;
  /** `danger` draws the border and the text in the error colour and adds space above the row. */
  readonly tone?: MenuRowTone;
  /** Makes the row a switch (`role="switch"`) in this state; omitted for a plain row. */
  readonly switchState?: MenuSwitchState;
  /** Receives the button, so the owner can move focus to it. */
  readonly rowRef?: (element: HTMLButtonElement) => void;
}

/**
 * One row of the device menu (DM-05): the look of the picker row (2 px ink border, bold
 * label, paper surface) at least 56 px high. The accessible name is the label alone, so the state
 * word of a switch, which is shown beside it, is not part of the name (DM-06).
 */
export const MenuRow: Component<MenuRowProps> = (props) => {
  const labelId = createUniqueId();
  return (
    <li class={classNames([styles["item"], props.tone === "danger" ? styles["gap"] : undefined])}>
      <button
        type="button"
        class={classNames([styles["row"], props.tone === "danger" ? styles["danger"] : undefined])}
        role={props.switchState === undefined ? undefined : "switch"}
        aria-checked={props.switchState?.on}
        aria-labelledby={labelId}
        ref={(element) => {
          props.rowRef?.(element);
        }}
        onClick={() => {
          props.onActivate();
        }}
      >
        <span class={styles["icon"]} aria-hidden="true">
          {props.icon}
        </span>
        <span id={labelId} class={styles["label"]}>
          {props.label}
        </span>
        <Show when={props.switchState}>
          {(state) => (
            <>
              <span class={styles["state"]} aria-hidden="true">
                {state().word}
              </span>
              <span class={styles["track"]} aria-hidden="true">
                <span class={styles["knob"]} />
              </span>
            </>
          )}
        </Show>
        <Show when={props.chevron === true}>
          <ChevronRightIcon class={styles["chevron"]} />
        </Show>
      </button>
    </li>
  );
};
