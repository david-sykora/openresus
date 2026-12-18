import { For } from "solid-js";

import { RotaryControl } from "@openresus/device-sdk/controls";
import { Hotspot } from "@openresus/device-sdk/stage";
import type { Translator } from "@openresus/i18n";

import { deviceFrontUrl } from "../device-front.js";
import { rotateEvents } from "../input/panel-events.js";
import { deviceLayout } from "../layout.generated.js";
import styles from "./FrontPanel.module.css";
import { IndicatorLamp } from "./IndicatorLamp.js";
import { LAMPS } from "./indicators.js";

import type { Indicators, MonitorB8Event } from "../machine/index.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link FrontPanel}. */
export interface FrontPanelProps {
  /** Sends an event to the machine. */
  readonly send: (event: MonitorB8Event) => void;
  /** The indicators derived from the machine at the current instant (B8-CTL-056). */
  readonly indicators: Accessor<Indicators>;
  readonly i18n: Translator;
}

/** The position and size of the device image, in stage px (the layout image rectangle). */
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
 * The device front: the image, the lamps of the four indicators, the on/standby hotspot that sends
 * `press.power` at the press (B8-CTL-040) and the rotary knob that sends one `knob.rotate` per
 * detent and `knob.press` (B8-CTL-030, B8-CTL-031). It holds no device logic (UI-41) and draws no
 * hotspot for the decorative parts (B8-CTL-008).
 */
export const FrontPanel: Component<FrontPanelProps> = (props) => (
  <>
    <img
      class={styles["image"]}
      src={deviceFrontUrl}
      alt={props.i18n.t("device.monitorB8.frontPanel.imageAlt")}
      draggable={false}
      style={imageStyle()}
    />
    <For each={LAMPS}>{(lamp) => <IndicatorLamp lamp={lamp} indicators={props.indicators} />}</For>
    <Hotspot
      element={deviceLayout.elements.power_button}
      label={props.i18n.t("device.monitorB8.control.powerButton")}
      onDown={() => {
        props.send({ type: "press.power" });
      }}
    />
    <RotaryControl
      element={deviceLayout.elements.knob}
      label={props.i18n.t("device.monitorB8.control.knob")}
      onRotate={(delta) => {
        rotateEvents(delta).forEach(props.send);
      }}
      onPress={() => {
        props.send({ type: "knob.press" });
      }}
    />
  </>
);
