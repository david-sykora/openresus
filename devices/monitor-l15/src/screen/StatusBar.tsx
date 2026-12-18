import { Show, createMemo } from "solid-js";

import { BatteryTile } from "./BatteryTile.js";
import { clockText } from "./clock-text.js";
import { STATUS_BAR, SCREEN_SURFACE, TIME_POSITION } from "./layout.js";
import { useScreen } from "./screen-context.js";
import { ScreenText } from "./ScreenText.js";
import { HeartSymbol } from "./Shapes.js";
import { EnergyTile, WirelessTile } from "./Tiles.js";

import type { Component } from "solid-js";

/** Props of {@link StatusBar}. */
export interface StatusBarProps {
  /** The heart flashes: a QRS was detected (L15-SCR-010). */
  readonly heartLit: boolean;
}

/**
 * The status bar (L15-SCR-069): the band, the time (L15-SCR-011), the heart
 * symbol (L15-SCR-010) and the four status tiles (L15-SCR-070).
 */
export const StatusBar: Component<StatusBarProps> = (props) => {
  const screen = useScreen();
  const time = createMemo(() => {
    const { setup, poweredOnAtMs } = screen.snapshot().context;
    return clockText(setup.general.clockMode, screen.wallEpochMs(), screen.nowMs(), poweredOnAtMs);
  });
  return (
    <g data-testid="status-bar">
      <rect
        x={STATUS_BAR.x}
        y={STATUS_BAR.y}
        width={SCREEN_SURFACE.width}
        height={STATUS_BAR.height}
        fill={screen.palette().band}
      />
      <ScreenText
        textClass="time"
        x={TIME_POSITION.x}
        y={TIME_POSITION.y}
        anchor="middle"
        fill={screen.palette().bandText}
      >
        {time()}
      </ScreenText>
      <Show when={props.heartLit}>
        <HeartSymbol fill={screen.palette().heart} />
      </Show>
      <WirelessTile />
      <BatteryTile well={1} />
      <BatteryTile well={2} />
      <EnergyTile />
    </g>
  );
};
