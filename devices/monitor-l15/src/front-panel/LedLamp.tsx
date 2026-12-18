import { createMemo } from "solid-js";

import type { LayoutElement } from "@openresus/device-sdk";

import { ledOf } from "../machine/index.js";
import styles from "./FrontPanel.module.css";

import type { LedStates } from "../machine/index.js";
import type { FrontLed } from "./leds.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link LedLamp}. */
export interface LedLampProps {
  readonly led: FrontLed;
  readonly element: LayoutElement;
  /** The state of all LEDs at the current instant. */
  readonly states: Accessor<LedStates>;
}

/**
 * One lamp over the device art: invisible while its LED is off, in its colour
 * while it is lit (L15-CTL-092: it follows the state in the same frame).
 */
export const LedLamp: Component<LedLampProps> = (props) => {
  const lit = createMemo(() => ledOf(props.states(), props.led.id).lit);
  const lampStyle = (): JSX.CSSProperties => {
    const { x, y, width, height, shape } = props.element;
    return {
      left: `${String(x)}px`,
      top: `${String(y)}px`,
      width: `${String(width)}px`,
      height: `${String(height)}px`,
      "background-color": props.led.colour,
      "border-radius":
        shape === "ellipse" ? `${String(width / 2)}px / ${String(height / 2)}px` : "0px",
    };
  };
  return (
    <div
      class={styles["lamp"]}
      style={lampStyle()}
      data-led-id={props.led.id}
      data-lit={lit() ? "true" : "false"}
      aria-hidden="true"
    />
  );
};
