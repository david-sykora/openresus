import { createMemo, For } from "solid-js";

import { SubStage } from "@openresus/device-sdk/stage";
import type { Translator } from "@openresus/i18n";

import { deviceFrontUrl } from "./device-front.js";
import { FRONT_CONTROLS } from "./front-panel/controls.js";
import { FrontControlView } from "./front-panel/FrontControlView.js";
import { FrontOverlay } from "./front-panel/FrontOverlay.js";
import { stageKeyEvents } from "./input/panel-events.js";
import { deviceLayout } from "./layout.generated.js";
import {
  brightnessOf,
  countdownOf,
  indicatorsOf,
  isPowered,
  paletteOf,
  powerStateOf,
  screenViewOf,
} from "./machine/index.js";
import styles from "./MonitorD3View.module.css";
import { plainText } from "./plain-text.js";
import { SCREEN_FIT, SCREEN_SURFACE } from "./screen/layout.js";
import { Screen } from "./screen/Screen.js";

import type { MachineSnapshot } from "./machine/index.js";
import type { MonitorD3Runtime } from "./runtime.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link MonitorD3View}. */
export interface MonitorD3ViewProps {
  readonly runtime: MonitorD3Runtime;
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
 * The scene of MonitorD3: the device front, the lit parts over it (the knob cap and pointer, the
 * alarm lamp, the status window, the key-row symbols and key lights, D3-CTL-006), the 800 x 480
 * screen on a sub-stage in `screen` with one scale per axis (D3-CTL-012, D3-SCR-003), which draws the main screen of 02 from the
 * state, the clock tick and the clock (D3-SCR-006 to D3-SCR-058) and one hotspot for each of the 20
 * controls, named from the catalogue (D3-CTL-014). A key sends `press.<id>` at the pointer down and
 * `release.<id>` at the pointer up (D3-CTL-020), the navigation knob `navKnob.press`, a mode label
 * `modeKnob.turn` and the mode knob body `modeKnob.rotate`. The navigation knob turns one detent per
 * wheel event, per 30 degrees of drag and per arrow key; the arrow keys, Enter and Space on the
 * focused stage are knob turns and a knob press (D3-CTL-050 to D3-CTL-052). The indicator elements have no hotspot
 * (D3-CTL-013). The view holds no device logic (UI-41): it renders the state of the machine.
 */
export const MonitorD3View: Component<MonitorD3ViewProps> = (props) => {
  const snapshot = (): MachineSnapshot => props.runtime.snapshot();
  const indicators = createMemo(() => indicatorsOf(snapshot(), props.runtime.tick()));
  const position = createMemo(() => snapshot().context.knob);
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) {
      return;
    }
    const events = stageKeyEvents(event.key, event.target === event.currentTarget);
    if (events.length > 0) {
      event.preventDefault();
      events.forEach(props.runtime.send);
    }
  };
  return (
    <div class={styles["root"]} tabindex={-1} onKeyDown={onKeyDown} data-testid="monitor-d3">
      <img
        class={styles["image"]}
        src={deviceFrontUrl}
        alt={props.i18n.t("device.monitorD3.frontPanel.imageAlt")}
        draggable={false}
        style={imageStyle()}
      />
      <FrontOverlay indicators={indicators} position={position} />
      <SubStage surface={SCREEN_SURFACE} area={deviceLayout.elements.screen} fit={SCREEN_FIT}>
        <Screen
          view={screenViewOf(snapshot())}
          powerState={powerStateOf(snapshot())}
          powered={isPowered(snapshot())}
          palette={paletteOf(snapshot())}
          brightness={brightnessOf(snapshot())}
          countdown={countdownOf(snapshot())}
          main={{
            snapshot: props.runtime.snapshot,
            tick: props.runtime.tick,
            clock: props.runtime.clock,
          }}
          i18n={props.i18n}
        />
      </SubStage>
      <For each={FRONT_CONTROLS}>
        {(control) => (
          <FrontControlView
            control={control}
            label={plainText(props.i18n, control.labelKey)}
            send={props.runtime.send}
          />
        )}
      </For>
    </div>
  );
};
