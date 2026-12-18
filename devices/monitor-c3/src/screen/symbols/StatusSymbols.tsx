import { For } from "solid-js";

import type { SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/** Props of {@link BatterySymbol}. */
export interface BatterySymbolProps extends SymbolProps {
  /** The bars filled, 0 to 4 (C3-PWR-042). */
  readonly bars: number;
}

/** The bars of the battery symbol from the bottom up: top row of the bar inside the 9 x 16 px box. */
const BAR_TOPS = [13, 10, 7, 4] as const;

/**
 * The battery symbol of the energy block: 9 x 16 px with a terminal on top and four bar places
 * that fill from the bottom (C3-SCR-011, C3-PWR-042).
 */
export const BatterySymbol: Component<BatterySymbolProps> = (props) => (
  <g data-symbol="battery" data-bars={props.bars}>
    <rect x={props.x + 3} y={props.y} width="3" height="2" fill={props.colour} />
    <rect
      x={props.x + 0.5}
      y={props.y + 2.5}
      width="8"
      height="13"
      fill="none"
      stroke={props.colour}
      stroke-width="1"
    />
    <For each={BAR_TOPS.slice(0, props.bars)}>
      {(top) => <rect x={props.x + 2} y={props.y + top} width="5" height="2" fill={props.colour} />}
    </For>
  </g>
);

/** Props of {@link PlugSymbol}. */
export interface PlugSymbolProps extends SymbolProps {
  /** The small flash while a present battery is below 100 % (C3-SCR-011, C3-PWR-056). */
  readonly charging: boolean;
  /** The colour the flash is cut out in: the fill of the line. */
  readonly cutout: string;
}

/** The plug symbol of the energy block in place of the battery, 9 x 16 px (C3-SCR-011). */
export const PlugSymbol: Component<PlugSymbolProps> = (props) => (
  <g data-symbol="plug" data-charging={props.charging ? "true" : "false"}>
    <rect x={props.x + 2} y={props.y} width="1" height="4" fill={props.colour} />
    <rect x={props.x + 6} y={props.y} width="1" height="4" fill={props.colour} />
    <rect x={props.x + 1} y={props.y + 4} width="7" height="6" fill={props.colour} />
    <rect x={props.x + 4} y={props.y + 10} width="1" height="6" fill={props.colour} />
    {props.charging ? (
      <polygon
        data-symbol="flash"
        points={`${String(props.x + 5)},${String(props.y + 5)} ${String(props.x + 3)},${String(props.y + 8)} ${String(props.x + 4.5)},${String(props.y + 8)} ${String(props.x + 3.5)},${String(props.y + 9.5)} ${String(props.x + 6)},${String(props.y + 7)} ${String(props.x + 4.5)},${String(props.y + 7)}`}
        fill={props.cutout}
      />
    ) : null}
  </g>
);
