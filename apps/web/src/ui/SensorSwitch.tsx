import { Show, createMemo, createUniqueId } from "solid-js";

import styles from "./SensorSwitch.module.css";

import type { Component } from "solid-js";

/** Props of a {@link SensorSwitch} that switches a sensor. */
export interface SensorControlProps {
  /** Selects this variant; the default. */
  readonly variant?: "switch";
  /** The sensor's label under the track and the accessible name ("ECG leads"). A long one is cut. */
  readonly label: string;
  /** Whether the sensor is on. */
  readonly checked: boolean;
  /**
   * The state as a word for assistive technology ("on", "off", "waiting for the answer"): the
   * description of the switch, so the state never rests on colour alone (UI-32).
   */
  readonly stateText: string;
  /** A change of the sensor is waiting for its answer: busy, not operable. */
  readonly pending?: boolean;
  /** Muted and not operable. */
  readonly disabled?: boolean;
  /** Called with the new state. */
  readonly onChange: (checked: boolean) => void;
}

/** Props of a {@link SensorSwitch} for a vital sign that has no sensor of its own. */
export interface SensorPlaceholderProps {
  /** Selects this variant: a dashed card with a text and no control. */
  readonly variant: "placeholder";
  /** The text in the card ("no sensor"). */
  readonly label: string;
}

/** Props of {@link SensorSwitch}. */
export type SensorSwitchProps = SensorControlProps | SensorPlaceholderProps;

/** The state the card is drawn in: pending first, then disabled, then the switch itself. */
function stateOf(
  pending: boolean | undefined,
  disabled: boolean | undefined,
  checked: boolean,
): string {
  if (pending === true) {
    return "pending";
  }
  if (disabled === true) {
    return "disabled";
  }
  return checked ? "on" : "off";
}

/** Props of {@link SensorCard}. */
interface SensorCardProps {
  readonly control: SensorControlProps;
}

/**
 * The card of a sensor (MX-115): one `button role="switch"` across the whole card with the track and
 * the knob on top and the label under them. The state word is the description of the switch and sits
 * beside the button, so it is not part of the name.
 */
const SensorCard: Component<SensorCardProps> = (props) => {
  const hintId = `${createUniqueId()}-state`;
  const busy = (): boolean => props.control.pending === true;
  return (
    <div class={styles["root"]}>
      <button
        type="button"
        role="switch"
        class={styles["card"]}
        data-state={stateOf(props.control.pending, props.control.disabled, props.control.checked)}
        aria-checked={props.control.checked}
        aria-describedby={hintId}
        aria-busy={busy() ? true : undefined}
        disabled={props.control.disabled === true || busy()}
        title={props.control.label}
        onClick={() => {
          props.control.onChange(!props.control.checked);
        }}
      >
        <span class={styles["track"]} aria-hidden="true">
          <span class={styles["knob"]} />
        </span>
        <span class={styles["label"]}>{props.control.label}</span>
      </button>
      <span class={styles["hint"]} id={hintId}>
        {props.control.stateText}
      </span>
    </div>
  );
};

/**
 * The sensor card of the run screen (MX-115): the whole card is one switch, 56 px high,
 * with a 36 x 20 px track, the label under it in 11 px bold on one line (cut with an ellipsis, the
 * full text is the accessible name), and the state word as its description. On draws the card in the
 * ok tint with an ok border, off is neutral, pending is busy and disabled is muted. The `placeholder`
 * variant is a dashed card of the same size with a text and no control, for a vital sign without a
 * sensor.
 */
export const SensorSwitch: Component<SensorSwitchProps> = (props) => {
  const placeholderProps = createMemo(() => (props.variant === "placeholder" ? props : undefined));
  const controlProps = createMemo(() => (props.variant === "placeholder" ? undefined : props));
  return (
    <Show
      when={placeholderProps()}
      fallback={
        <Show when={controlProps()}>{(control) => <SensorCard control={control()} />}</Show>
      }
    >
      {(placeholder) => (
        <div class={styles["placeholder"]} title={placeholder().label}>
          <span>{placeholder().label}</span>
        </div>
      )}
    </Show>
  );
};
