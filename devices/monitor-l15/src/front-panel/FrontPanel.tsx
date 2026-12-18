import { For } from "solid-js";

import { RotaryControl } from "@openresus/device-sdk/controls";
import { Hotspot } from "@openresus/device-sdk/stage";
import type { Translator } from "@openresus/i18n";

import { deviceFrontUrl } from "../device-front.js";
import { deviceLayout } from "../layout.generated.js";
import { plainText } from "../plain-text.js";
import { DIAL_ELEMENT, DIAL_LABEL_KEY, FRONT_CONTROLS } from "./controls.js";
import styles from "./FrontPanel.module.css";
import { LedLamp } from "./LedLamp.js";
import { FRONT_LEDS } from "./leds.js";
import { pressEvent, releaseEvent, rotateEvents } from "./panel-events.js";

import type { LedStates, MachineEvent } from "../machine/index.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link FrontPanel}. */
export interface FrontPanelProps {
  /** Sends an event to the machine. */
  readonly send: (event: MachineEvent) => void;
  /** The LEDs derived from the machine at the current instant (L15-CTL-092). */
  readonly leds: Accessor<LedStates>;
  readonly i18n: Translator;
}

/** The size of the device image, in stage px (the layout image rectangle). */
function imageStyle(): JSX.CSSProperties {
  const { x, y, width, height } = deviceLayout.image;
  return {
    left: `${String(x)}px`,
    top: `${String(y)}px`,
    width: `${String(width)}px`,
    height: `${String(height)}px`,
  };
}

/**
 * The device front: the image, one lamp per LED, one hotspot per control that
 * sends `press.<id>` on down and `release.<id>` on up (L15-CTL-060), and the
 * speed dial (L15-CTL-050, L15-CTL-051). It holds no device logic (UI-41).
 */
export const FrontPanel: Component<FrontPanelProps> = (props) => (
  <>
    <img
      class={styles["image"]}
      src={deviceFrontUrl}
      alt={props.i18n.t("device.monitorL15.frontPanel.imageAlt")}
      draggable={false}
      style={imageStyle()}
    />
    <For each={FRONT_LEDS}>
      {(led) => <LedLamp led={led} element={led.element} states={props.leds} />}
    </For>
    <For each={FRONT_CONTROLS}>
      {(control) => (
        <Hotspot
          element={control.element}
          label={plainText(props.i18n, control.labelKey)}
          onDown={() => {
            props.send(pressEvent(control.id));
          }}
          onUp={() => {
            props.send(releaseEvent(control.id));
          }}
        />
      )}
    </For>
    <RotaryControl
      element={DIAL_ELEMENT}
      label={plainText(props.i18n, DIAL_LABEL_KEY)}
      onRotate={(delta) => {
        rotateEvents(delta).forEach(props.send);
      }}
      onPress={() => {
        props.send({ type: "dial.press" });
      }}
    />
  </>
);
