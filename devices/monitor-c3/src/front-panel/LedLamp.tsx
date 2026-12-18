import { createMemo } from "solid-js";

import styles from "./FrontPanel.module.css";
import { lampAppearance } from "./leds.js";

import type { Leds } from "../machine/index.js";
import type { FrontLed } from "./leds.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link LedLamp}. */
export interface LedLampProps {
  readonly led: FrontLed;
  /** The LEDs derived from the machine at the current instant. */
  readonly leds: Accessor<Leds>;
}

/**
 * One lamp over the device art (C3-CTL-055): it follows the LEDs of the machine in the same frame
 * (C3-CTL-046) and never takes pointer input, so the dial gestures reach the jog dial through
 * the jog-dial light.
 */
export const LedLamp: Component<LedLampProps> = (props) => {
  const appearance = createMemo(() => lampAppearance(props.led.id, props.leds()));
  const lampStyle = (): JSX.CSSProperties => {
    const { x, y, width, height } = props.led.element;
    return {
      left: `${String(x)}px`,
      top: `${String(y)}px`,
      width: `${String(width)}px`,
      height: `${String(height)}px`,
      "background-color": appearance().colour,
      opacity: appearance().opacity,
      "border-radius": `${String(width / 2)}px / ${String(height / 2)}px`,
    };
  };
  return (
    <div
      class={styles["lamp"]}
      style={lampStyle()}
      data-led-id={props.led.id}
      data-lit={appearance().lit ? "true" : "false"}
      aria-hidden="true"
    />
  );
};
