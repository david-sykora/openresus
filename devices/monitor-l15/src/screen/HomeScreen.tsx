import { ChannelLabels } from "./channels/ChannelLabels.js";
import { LeadLabel, OutlineBox } from "./HomeOverlays.js";
import { CHANNEL_AREAS, SCREEN_SURFACE } from "./layout.js";
import { MenuLayer } from "./MenuLayer.js";
import { MessageArea } from "./MessageArea.js";
import { PacingLayer } from "./PacingLayer.js";
import { useScreen } from "./screen-context.js";
import { StatusBar } from "./StatusBar.js";
import { DischargeDim, SyncBlank, TherapyLayer } from "./TherapyLayer.js";
import { VitalColumn } from "./VitalColumn.js";

import type { Component } from "solid-js";

/** Props of {@link HomeScreen}. */
export interface HomeScreenProps {
  /** The heart symbol is lit (L15-SCR-010): a QRS was detected a moment ago. */
  readonly heartLit: boolean;
}

/**
 * The background: the whole screen but the channel areas, which stay open for
 * the canvases of the channel layer under the SVG (L15-SCR-063).
 */
const BACKGROUND_PATH = [
  `M0 0H${String(SCREEN_SURFACE.width)}V${String(SCREEN_SURFACE.height)}H0Z`,
  ...Object.values(CHANNEL_AREAS).map(
    (area) =>
      `M${String(area.x)} ${String(area.y)}h${String(area.width)}v${String(area.height)}h${String(-area.width)}Z`,
  ),
].join("");

/**
 * The home screen (SC-004, SC-005) and the screens of the menus on top of it:
 * background, status bar (under the HR header, which it holds), vital column, lead label, message area, the
 * pacing dialog, the therapy panel, the speed dial outline (L15-SCR-054), the open menu over it (a menu panel hides what
 * the outline of channel 2 or 3 draws under it, OQ-355) and, for 0.3 s at a discharge, the dimming of the whole screen (L15-MAN-021) and, for 0.35 s at a synchronised discharge, the blank screen
 * (L15-SYN-008).
 */
export const HomeScreen: Component<HomeScreenProps> = (props) => {
  const screen = useScreen();
  return (
    <g data-testid="home-screen">
      <path
        data-testid="home-background"
        d={BACKGROUND_PATH}
        fill-rule="evenodd"
        fill={screen.palette().background}
      />
      <StatusBar heartLit={props.heartLit} />
      <VitalColumn />
      <LeadLabel />
      <ChannelLabels />
      <PacingLayer />
      <MessageArea />
      <TherapyLayer />
      <OutlineBox />
      <MenuLayer />
      <DischargeDim />
      <SyncBlank />
    </g>
  );
};
