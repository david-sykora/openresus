import { createMemo } from "solid-js";

import { SubStage } from "@openresus/device-sdk/stage";
import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";

import { FrontPanel } from "./front-panel/FrontPanel.js";
import { stageKeyEvents } from "./input/panel-events.js";
import { deviceLayout } from "./layout.generated.js";
import { alarmSignalsFor, indicatorsOf } from "./machine/index.js";
import styles from "./MonitorB8View.module.css";
import { SCREEN_SURFACE } from "./screen/layout.js";
import { Screen } from "./screen/Screen.js";

import type { MonitorB8Runtime } from "./runtime.js";
import type { Component } from "solid-js";

/** Props of {@link MonitorB8View}. */
export interface MonitorB8ViewProps {
  readonly runtime: MonitorB8Runtime;
  readonly i18n: Translator;
  /** Triggers the frames of the sweeps; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
}

/**
 * The scene of MonitorB8: the device front with its indicators, the on/standby hotspot and the
 * rotary knob, and the 1280 x 1024 screen with its touch layer on a sub-stage in `display_area`
 * (B8-CTL-003, B8-SCR-003). The arrow keys, Enter and Space on the focused stage are knob turns and
 * a knob press, Escape is the `Home` key event (B8-CTL-032). It holds no device logic (UI-41): it
 * sends the input events and draws the machine state.
 */
export const MonitorB8View: Component<MonitorB8ViewProps> = (props) => {
  const indicators = createMemo(() => {
    const snapshot = props.runtime.snapshot();
    return indicatorsOf(snapshot, alarmSignalsFor(snapshot, props.runtime.tick()));
  });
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
    <div class={styles["root"]} tabindex={-1} onKeyDown={onKeyDown} data-testid="monitor-b8">
      <FrontPanel send={props.runtime.send} indicators={indicators} i18n={props.i18n} />
      <SubStage surface={SCREEN_SURFACE} area={deviceLayout.elements.display_area}>
        <Screen
          snapshot={props.runtime.snapshot}
          tick={props.runtime.tick}
          clock={props.runtime.clock}
          {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          send={props.runtime.send}
          twelveLead={props.runtime.twelveLeadSources}
          i18n={props.i18n}
        />
      </SubStage>
    </div>
  );
};
