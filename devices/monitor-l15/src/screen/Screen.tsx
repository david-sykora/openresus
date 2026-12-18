import { Match, Switch } from "solid-js";

import { HeaderFrame, OffFrame, Splash, WhiteFrame } from "./BootFrames.js";
import fonts from "./fonts.module.css";
import { HomeScreen } from "./HomeScreen.js";
import { SCREEN_SURFACE, TILE_GRADIENT_ID } from "./layout.js";
import { ScreenContext } from "./screen-context.js";
import { createScreenModel } from "./screen-model.js";
import { TILE_COLOURS } from "./theme.js";

import type { ScreenSources } from "./screen-model.js";
import type { Component } from "solid-js";

/** How long the heart symbol stays lit after a QRS detection, in ms (L15-SCR-010, OQ-266). */
export const HEART_LIT_MS = 150;

/**
 * The 640 x 480 screen: an SVG drawn only from the machine snapshot, the
 * patient snapshot and the session time. It has no state of its own and no
 * device logic (UI-41).
 */
export const Screen: Component<ScreenSources> = (props) => {
  // The model reads the sources once; the sources themselves are accessors.

  const model = createScreenModel(props);
  const heartLit = (): boolean => {
    const { lastQrsAtMs } = model.monitoring();
    return lastQrsAtMs !== undefined && props.nowMs() - lastQrsAtMs < HEART_LIT_MS;
  };
  return (
    <svg
      class={fonts["screen"]}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${String(SCREEN_SURFACE.width)} ${String(SCREEN_SURFACE.height)}`}
      width={SCREEN_SURFACE.width}
      height={SCREEN_SURFACE.height}
      shape-rendering="crispEdges"
      role="img"
      aria-label={props.i18n.t("device.monitorL15.frontPanel.screenAlt")}
      data-testid="screen"
    >
      <defs>
        <linearGradient id={TILE_GRADIENT_ID} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color={TILE_COLOURS.gradientTop} />
          <stop offset="1" stop-color={TILE_COLOURS.gradientBottom} />
        </linearGradient>
      </defs>
      <ScreenContext.Provider value={model}>
        <Switch fallback={<HomeScreen heartLit={heartLit()} />}>
          <Match when={model.screenId() === undefined}>
            <OffFrame />
          </Match>
          <Match when={model.screenId() === "SC-001"}>
            <WhiteFrame />
          </Match>
          <Match when={model.screenId() === "SC-002"}>
            <Splash />
          </Match>
          <Match when={model.screenId() === "SC-003"}>
            <HeaderFrame />
          </Match>
        </Switch>
      </ScreenContext.Provider>
    </svg>
  );
};
