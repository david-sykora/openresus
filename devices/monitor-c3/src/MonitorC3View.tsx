import { createMemo } from "solid-js";

import { SubStage } from "@openresus/device-sdk/stage";
import type { SignalHistory } from "@openresus/device-sdk/twelve-lead";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";

import { FrontPanel } from "./front-panel/FrontPanel.js";
import { stageKeyEvents } from "./front-panel/panel-events.js";
import { deviceLayout } from "./layout.generated.js";
import { ledsOf } from "./machine/index.js";
import styles from "./MonitorC3View.module.css";
import { SCREEN_SURFACE } from "./screen/layout.js";
import { Screen } from "./screen/Screen.js";

import type { MachineEvent, MachineSnapshot } from "./machine/index.js";
import type { FrozenWindow } from "./twelve-lead/index.js";
import type { Accessor, Component } from "solid-js";

/** What the view reads from the running device and sends back. */
export interface ViewRuntime {
  readonly snapshot: Accessor<MachineSnapshot>;
  /** Changes with the injected clock, so that the clocks on the screen read again. */
  readonly tick: Accessor<number>;
  /** The history of the inputs of the ECG, which the preview of the diagnostic ECG samples (C3-L12-018). */
  readonly signalHistory: Accessor<SignalHistory>;
  /** The session time from which the history covers the signal (OQ-847). */
  readonly historyCoveredFromMs: Accessor<number | undefined>;
  /** The window `Start` saved, drawn by the frozen grid (C3-L12-026). */
  readonly ecg12Window: Accessor<FrozenWindow | undefined>;
  readonly send: (event: MachineEvent) => void;
}

/** Props of {@link MonitorC3View}. */
export interface MonitorC3ViewProps {
  readonly runtime: ViewRuntime;
  readonly i18n: Translator;
  /** The injected session clock (C3-SCR-098). */
  readonly clock: Clock;
}

/**
 * The scene of MonitorC3: the front panel with its keys, the jog dial and the LEDs, and the
 * 640 x 480 screen on a sub-stage in `monitor_area` (C3-CTL-001, C3-SCR-099). Escape and Backspace
 * on the focused stage are Home and Back, the arrow keys and Enter the jog dial (C3-CTL-052). It
 * holds no device logic (UI-41): it sends key, release and dial events and draws the machine state.
 */
export const MonitorC3View: Component<MonitorC3ViewProps> = (props) => {
  const leds = createMemo(() => ledsOf(props.runtime.snapshot()));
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
    <div class={styles["root"]} tabindex={-1} onKeyDown={onKeyDown} data-testid="monitor-c3">
      <FrontPanel send={props.runtime.send} leds={leds} i18n={props.i18n} />
      <SubStage surface={SCREEN_SURFACE} area={deviceLayout.elements.monitor_area}>
        <Screen
          snapshot={props.runtime.snapshot}
          tick={props.runtime.tick}
          signalHistory={props.runtime.signalHistory}
          historyCoveredFromMs={props.runtime.historyCoveredFromMs}
          ecg12Window={props.runtime.ecg12Window}
          i18n={props.i18n}
          clock={props.clock}
        />
      </SubStage>
    </div>
  );
};
