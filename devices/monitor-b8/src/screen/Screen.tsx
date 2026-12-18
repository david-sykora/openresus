import { Show, createMemo } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";

import { isPowered, poweringDownShown, powerStateOf, screenViewOf } from "../machine/index.js";
import { welcomeProgress } from "../power/boot-timeline.js";
import fonts from "./fonts.module.css";
import { MainScreen } from "./MainScreen.js";
import { PoweringDownWindow, WelcomeScreen } from "./PowerScreens.js";
import styles from "./Screen.module.css";
import { SCREEN_THEME } from "./theme.js";
import { TouchSurface } from "./TouchSurface.js";

import type { MachineSnapshot, MonitorB8Event } from "../machine/index.js";
import type { TwelveLeadSources } from "../twelve-lead/twelve-lead-sources.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link Screen}. */
export interface ScreenProps {
  /** The state of the machine. */
  readonly snapshot: Accessor<MachineSnapshot>;
  /**
   * The clock time as the screen reads it: the progress bar of the welcome screen follows it, and
   * the colon of the time blinks with it.
   */
  readonly tick: Accessor<number>;
  /** The injected session clock; the sweeps of the waveform fields draw for its time (B8-SCR-005). */
  readonly clock: Clock;
  /** Triggers the frames of the sweeps; the display refresh by default, a manual one in tests. */
  readonly scheduler?: FrameScheduler;
  /** Sends an event to the machine. */
  readonly send: (event: MonitorB8Event) => void;
  /** What the traces of the 12-lead view are drawn from (B8-L12-010). */
  readonly twelveLead: TwelveLeadSources;
  readonly i18n: Translator;
}

/**
 * The screen of MonitorB8: black in `noPower`, `standby`, `powerFail` and the first second of the
 * start-up, the welcome screen, the normal screen and the `Powering Down` window over it
 * (B8-CTL-003, B8-PWR-010 to B8-PWR-021). The touch layer is above everything. The faces and type
 * classes of `fonts.module.css` (B8-SCR-114) serve its texts.
 */
export const Screen: Component<ScreenProps> = (props) => {
  const view = createMemo(() => screenViewOf(props.snapshot()));
  const progress = createMemo(() =>
    welcomeProgress(props.snapshot().context.startedAt, props.tick()),
  );
  return (
    <div
      class={`${styles["screen"] ?? ""} ${fonts["base"] ?? ""}`}
      style={{
        "background-color":
          view() === "welcome" ? SCREEN_THEME.welcomeBackground : SCREEN_THEME.background,
      }}
      data-testid="monitor-b8-screen"
      data-powered={isPowered(props.snapshot()) ? "true" : "false"}
      data-screen={view()}
      data-power-state={powerStateOf(props.snapshot())}
    >
      <Show when={view() === "welcome"}>
        <WelcomeScreen progress={progress()} i18n={props.i18n} />
      </Show>
      <Show when={view() === "main"}>
        <MainScreen
          snapshot={props.snapshot}
          tick={props.tick}
          clock={props.clock}
          {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          twelveLead={props.twelveLead}
          i18n={props.i18n}
        />
      </Show>
      <Show when={poweringDownShown(props.snapshot())}>
        <PoweringDownWindow i18n={props.i18n} />
      </Show>
      <TouchSurface send={props.send} />
    </div>
  );
};
