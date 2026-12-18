import { Show, createMemo } from "solid-js";

import { SubStage } from "@openresus/device-sdk/stage";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";

import { FrontPanel } from "./front-panel/FrontPanel.js";
import styles from "./front-panel/FrontPanel.module.css";
import { pressEvent, releaseEvent } from "./front-panel/panel-events.js";
import { deviceLayout } from "./layout.generated.js";
import { deriveLeds, selectScreen, showsChannels } from "./machine/index.js";
import { ChannelLayer } from "./screen/channels/ChannelLayer.js";
import { SCREEN_SURFACE } from "./screen/layout.js";
import { Screen } from "./screen/Screen.js";

import type { MonitorRuntime } from "./runtime.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link MonitorL15View}. */
export interface MonitorL15ViewProps {
  readonly runtime: MonitorRuntime;
  readonly i18n: Translator;
  readonly patient: Accessor<PatientSnapshot | undefined>;
  /** The session clock the waveform channels sweep to. */
  readonly clock: Clock;
}

/** Key that stands for HOME SCREEN while the stage has focus (L15-CTL-052). */
const HOME_KEY = "Escape";

/** The root fills the stage, which is the art rectangle of the device (ADR 0026). */
const rootStyle: JSX.CSSProperties = { inset: "0" };

/**
 * The scene of MonitorL15: the front panel with its controls and LEDs and the
 * 640 x 480 screen in the display area. Escape on the focused stage is HOME
 * SCREEN (L15-CTL-052).
 */
export const MonitorL15View: Component<MonitorL15ViewProps> = (props) => {
  const leds = createMemo(() => deriveLeds(props.runtime.snapshot(), props.runtime.nowMs()));
  const channelsShown = createMemo(() => showsChannels(selectScreen(props.runtime.snapshot())));
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === HOME_KEY) {
      event.preventDefault();
      props.runtime.send(pressEvent("home"));
      props.runtime.send(releaseEvent("home"));
    }
  };
  return (
    <div
      class={styles["root"]}
      style={rootStyle}
      tabindex={-1}
      onKeyDown={onKeyDown}
      data-testid="monitor-l15"
    >
      <FrontPanel send={props.runtime.send} leds={leds} i18n={props.i18n} />
      <SubStage surface={SCREEN_SURFACE} area={deviceLayout.elements.display_area}>
        <Show when={channelsShown()}>
          <ChannelLayer
            snapshot={props.runtime.snapshot}
            patient={props.patient}
            clock={props.clock}
          />
        </Show>
        <Screen
          snapshot={props.runtime.snapshot}
          patient={props.patient}
          nowMs={props.runtime.nowMs}
          wallEpochMs={props.runtime.wallEpochMs}
          i18n={props.i18n}
        />
      </SubStage>
    </div>
  );
};
