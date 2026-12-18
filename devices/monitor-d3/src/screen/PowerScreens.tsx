import type { Translator } from "@openresus/i18n";

import fonts from "./fonts.module.css";
import {
  CLOSING_TEXT,
  SHUTDOWN_COUNT,
  SCREEN_SURFACE,
  SHUTDOWN_TEXT,
  SPLASH_WORDMARK,
  lineStyle,
  splashBandPath,
} from "./layout.js";
import styles from "./PowerScreens.module.css";
import { SCREEN_THEME } from "./theme.js";

import type { Component } from "solid-js";

/** Props of {@link SplashScreen}. */
export interface SplashScreenProps {
  readonly i18n: Translator;
}

/**
 * The splash (D3-PWR-011, D3-SCR-084): the whole surface white, the wordmark `MonitorD3`
 * about 176 px wide centred on (400, 99) in mid grey and bold, and a slate-blue band whose upper
 * edge is a curve rising to the right, filled to the bottom of the screen. Nothing else is drawn.
 */
export const SplashScreen: Component<SplashScreenProps> = (props) => (
  <div
    class={styles["surface"]}
    style={{ "background-color": SCREEN_THEME.splash.background }}
    data-testid="splash-screen"
  >
    <div
      class={`${styles["line"] ?? ""} ${fonts["splashWordmark"] ?? ""}`}
      style={{ ...lineStyle(SPLASH_WORDMARK), color: SCREEN_THEME.splash.wordmark }}
      data-testid="splash-wordmark"
      data-type="splashWordmark"
    >
      {props.i18n.t("device.monitorD3.name")}
    </div>
    <svg
      class={styles["band"]}
      width={SCREEN_SURFACE.width}
      height={SCREEN_SURFACE.height}
      viewBox={`0 0 ${String(SCREEN_SURFACE.width)} ${String(SCREEN_SURFACE.height)}`}
      data-testid="splash-band"
    >
      <path d={splashBandPath()} fill={SCREEN_THEME.splash.band} data-testid="splash-band-edge" />
    </svg>
  </div>
);

/** Props of {@link CountdownScreen}. */
export interface CountdownScreenProps {
  /** The count of the switch-off delay, 10 to 1 (D3-PWR-020). */
  readonly count: number;
  readonly i18n: Translator;
}

/**
 * The switch-off countdown (D3-PWR-020, D3-SCR-084): black with `System will shut down` and the
 * count `<n> s` below it, both white and bold; nothing else is drawn.
 */
export const CountdownScreen: Component<CountdownScreenProps> = (props) => (
  <div
    class={styles["surface"]}
    style={{ "background-color": SCREEN_THEME.shutdown.background }}
    data-testid="countdown-screen"
  >
    <div
      class={`${styles["line"] ?? ""} ${fonts["shutdownText"] ?? ""}`}
      style={{ ...lineStyle(SHUTDOWN_TEXT), color: SCREEN_THEME.shutdown.text }}
      data-testid="shutdown-text"
      data-type="shutdownText"
    >
      {props.i18n.t("device.monitorD3.screen.systemWillShutDown")}
    </div>
    <div
      class={`${styles["line"] ?? ""} ${fonts["shutdownCount"] ?? ""}`}
      style={{ ...lineStyle(SHUTDOWN_COUNT), color: SCREEN_THEME.shutdown.text }}
      data-testid="shutdown-count"
      data-type="shutdownCount"
    >
      {props.i18n.t("device.monitorD3.screen.shutdownCount", { seconds: props.count })}
    </div>
  </div>
);

/** Props of {@link ClosingScreen}. */
export interface ClosingScreenProps {
  readonly i18n: Translator;
}

/** The closing phase (D3-PWR-023, D3-SCR-084): black with only `Shutting down...` in white and bold. */
export const ClosingScreen: Component<ClosingScreenProps> = (props) => (
  <div
    class={styles["surface"]}
    style={{ "background-color": SCREEN_THEME.shutdown.background }}
    data-testid="closing-screen"
  >
    <div
      class={`${styles["line"] ?? ""} ${fonts["shutdownText"] ?? ""}`}
      style={{ ...lineStyle(CLOSING_TEXT), color: SCREEN_THEME.shutdown.text }}
      data-testid="closing-text"
      data-type="shutdownText"
    >
      {props.i18n.t("device.monitorD3.screen.shuttingDown")}
    </div>
  </div>
);
