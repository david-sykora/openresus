import { Match, Switch } from "solid-js";

import type { FrameScheduler } from "@openresus/device-sdk/sweep";
import type { Translator } from "@openresus/i18n";
import type { Clock } from "@openresus/kernel";

import { ShutdownScreen, SplashScreen } from "./BootScreens.js";
import { SCREEN_HEIGHT, SCREEN_WIDTH } from "./geometry.js";
import { MonitoringView } from "./MonitoringView.js";
import { createScreenModel } from "./screen-model.js";
import styles from "./Screen.module.css";
import { FIXED_COLOURS } from "./theme.js";

import type { ScreenSources } from "./screen-model.js";
import type { Component, ParentComponent } from "solid-js";

/** Props of {@link Screen}. */
export interface ScreenProps extends ScreenSources {
  readonly i18n: Translator;
  /** The injected session clock the curves draw for (C3-SCR-098). */
  readonly clock: Clock;
  /** Triggers the frames of the curve canvases; the display refresh by default. */
  readonly scheduler?: FrameScheduler;
}

/** One full-screen drawing of the power area. */
const Frame: ParentComponent = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox={`0 0 ${String(SCREEN_WIDTH)} ${String(SCREEN_HEIGHT)}`}
    width={SCREEN_WIDTH}
    height={SCREEN_HEIGHT}
  >
    {props.children}
  </svg>
);

/**
 * The 640 x 480 screen (C3-SCR-001): dark while the device is off, then the splash screen, the
 * blank screen, the progressive draw of the monitoring view, the monitoring view and the shutdown
 * image. It is a pure function of the machine state and the injected clock (C3-SCR-098) and holds
 * no device logic (UI-41).
 */
export const Screen: Component<ScreenProps> = (props) => {
  const model = createScreenModel(props);
  return (
    <div
      class={styles["screen"]}
      style={{ "background-color": FIXED_COLOURS.glass }}
      role="img"
      aria-label={props.i18n.t("device.monitorC3.frontPanel.screenAlt")}
      data-testid="monitor-c3-screen"
      data-screen={model.screen().name}
    >
      <Switch>
        <Match when={model.screen().name === "splash"}>
          <Frame>
            <SplashScreen textKeys={model.screen().textKeys} i18n={props.i18n} />
          </Frame>
        </Match>
        <Match when={model.screen().name === "blank"}>
          <Frame>
            <rect width={SCREEN_WIDTH} height={SCREEN_HEIGHT} fill={FIXED_COLOURS.white} />
          </Frame>
        </Match>
        <Match when={model.screen().name === "shutdown"}>
          <Frame>
            <ShutdownScreen textKeys={model.screen().textKeys} i18n={props.i18n} />
          </Frame>
        </Match>
        <Match when={model.screen().name === "drawing" || model.screen().name === "home"}>
          <MonitoringView
            model={model}
            i18n={props.i18n}
            clock={props.clock}
            {...(props.scheduler === undefined ? {} : { scheduler: props.scheduler })}
          />
        </Match>
      </Switch>
    </div>
  );
};
