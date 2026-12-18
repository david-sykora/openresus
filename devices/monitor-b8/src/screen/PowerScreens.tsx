import type { Translator } from "@openresus/i18n";

import fonts from "./fonts.module.css";
import {
  POWERING_DOWN_WINDOW,
  WELCOME_BAR,
  WELCOME_BAR_OUTLINE_PX,
  WELCOME_SUBTITLE,
  WELCOME_SUBTITLE_FONT_PX,
  WELCOME_WORDMARK,
  WELCOME_WORDMARK_FONT_PX,
  WINDOW_TITLE_BAR_HEIGHT,
  WINDOW_TITLE_LEFT,
  WINDOW_TITLE_LINE_HEIGHT,
  boxStyle,
} from "./layout.js";
import styles from "./PowerScreens.module.css";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES } from "./typography.js";

import type { Component } from "solid-js";

/** Props of {@link WelcomeScreen}. */
export interface WelcomeScreenProps {
  /** How far the progress bar has filled, from 0 to 1 (B8-PWR-012). */
  readonly progress: number;
  readonly i18n: Translator;
}

/**
 * The welcome screen (B8-PWR-011, B8-PWR-012): the wordmark in light grey, regular weight (the
 * message face), centred on the screen, the line `Critical Care` 88 px below its centre in smaller
 * grey type and the 480 x 8 px progress bar under the texts, outlined in mid grey and filling blue
 * from the left. No picture, no other name.
 */
export const WelcomeScreen: Component<WelcomeScreenProps> = (props) => {
  const inner = (): number => WELCOME_BAR.width - 2 * WELCOME_BAR_OUTLINE_PX;
  return (
    <div class={`${styles["welcome"] ?? ""} ${fonts["base"] ?? ""}`} data-testid="welcome-screen">
      <div
        class={`${styles["wordmark"] ?? ""} ${fonts["message"] ?? ""}`}
        style={{
          ...boxStyle(WELCOME_WORDMARK),
          "font-size": `${String(WELCOME_WORDMARK_FONT_PX)}px`,
          "line-height": `${String(WELCOME_WORDMARK.height)}px`,
          color: SCREEN_THEME.welcomeWordmark,
        }}
        data-face={TYPE_CLASSES.message.face}
        data-testid="welcome-wordmark"
      >
        {props.i18n.t("device.monitorB8.screen.welcomeWordmark")}
      </div>
      <div
        class={styles["subtitle"]}
        style={{
          ...boxStyle(WELCOME_SUBTITLE),
          "font-size": `${String(WELCOME_SUBTITLE_FONT_PX)}px`,
          "line-height": `${String(WELCOME_SUBTITLE.height)}px`,
          color: SCREEN_THEME.welcomeSubtitle,
        }}
        data-testid="welcome-subtitle"
      >
        {props.i18n.t("device.monitorB8.screen.welcomeSubtitle")}
      </div>
      <div
        class={styles["bar"]}
        style={{
          ...boxStyle(WELCOME_BAR),
          "border-width": `${String(WELCOME_BAR_OUTLINE_PX)}px`,
          "border-color": SCREEN_THEME.welcomeBarOutline,
        }}
        data-testid="welcome-bar"
      >
        <div
          style={{
            width: `${String(inner() * props.progress)}px`,
            height: `${String(WELCOME_BAR.height - 2 * WELCOME_BAR_OUTLINE_PX)}px`,
            "background-color": SCREEN_THEME.welcomeBarFill,
          }}
          data-testid="welcome-bar-fill"
        />
      </div>
    </div>
  );
};

/** Props of {@link PoweringDownWindow}. */
export interface PoweringDownWindowProps {
  readonly i18n: Translator;
}

/**
 * The `Powering Down` window (B8-PWR-021): 480 x 140 px centred on the screen in the style of the
 * menu panels, a title bar with the title and an empty body. It covers what is below it and takes
 * no input: it is no focus target.
 */
export const PoweringDownWindow: Component<PoweringDownWindowProps> = (props) => (
  <div
    class={`${styles["window"] ?? ""} ${fonts["menuTitle"] ?? ""}`}
    style={{ ...boxStyle(POWERING_DOWN_WINDOW), "background-color": SCREEN_THEME.panelFill }}
    data-testid="powering-down-window"
  >
    <div
      class={styles["windowTitle"]}
      style={{
        height: `${String(WINDOW_TITLE_BAR_HEIGHT)}px`,
        "padding-left": `${String(WINDOW_TITLE_LEFT)}px`,
        "background-color": SCREEN_THEME.panelTitleFill,
        color: SCREEN_THEME.menuText,
      }}
    >
      {props.i18n.t("device.monitorB8.screen.poweringDownTitle")}
    </div>
    <div
      class={styles["windowLine"]}
      style={{
        top: `${String(WINDOW_TITLE_BAR_HEIGHT)}px`,
        height: `${String(WINDOW_TITLE_LINE_HEIGHT)}px`,
        "background-color": SCREEN_THEME.panelLine,
      }}
    />
  </div>
);
