import { Match, Switch } from "solid-js";

import type { Component } from "solid-js";

/** The symbol after a counter of the panel (C3-MAN-013, C3-AED-018). */
export type CounterSymbolKind = "clock" | "shock" | "cpr";

/** Props of {@link CounterSymbol}. */
export interface CounterSymbolProps {
  readonly kind: CounterSymbolKind;
  /** The top left corner of the square the symbol stands in. */
  readonly x: number;
  readonly y: number;
  /** The side of the square. */
  readonly side: number;
  readonly colour: string;
}

/** Corner points of the bolt in a square of side 12, scaled to the side. */
const BOLT: readonly (readonly [number, number])[] = [
  [8, 0],
  [2, 7],
  [6, 7],
  [4, 12],
  [11, 4],
  [7, 4],
];

/** A polygon from points in a square of side 12, scaled to `side`. */
function pointsOf(
  shape: readonly (readonly [number, number])[],
  props: CounterSymbolProps,
): string {
  const scale = props.side / 12;
  return shape
    .map(([dx, dy]) => `${String(props.x + dx * scale)},${String(props.y + dy * scale)}`)
    .join(" ");
}

/**
 * The hourglass of the mode clock, the bolt of the shock counter and the small pie of the CPR
 * timer, drawn as shapes so that they do not depend on a glyph of the font (C3-MAN-013, OQ-668,
 * OQ-773).
 */
export const CounterSymbol: Component<CounterSymbolProps> = (props) => {
  const half = (): number => props.side / 2;
  return (
    <g data-symbol={`counter-${props.kind}`}>
      <Switch>
        <Match when={props.kind === "clock"}>
          <polygon
            points={pointsOf(
              [
                [0, 0],
                [12, 0],
                [6, 6],
              ],
              props,
            )}
            fill={props.colour}
          />
          <polygon
            points={pointsOf(
              [
                [6, 6],
                [12, 12],
                [0, 12],
              ],
              props,
            )}
            fill={props.colour}
          />
        </Match>
        <Match when={props.kind === "shock"}>
          <polygon points={pointsOf(BOLT, props)} fill={props.colour} />
        </Match>
        <Match when={props.kind === "cpr"}>
          <circle
            cx={props.x + half()}
            cy={props.y + half()}
            r={half() - 0.5}
            fill="none"
            stroke={props.colour}
            stroke-width="1"
          />
          <path
            d={`M ${String(props.x + half())} ${String(props.y + half())} L ${String(props.x + half())} ${String(props.y + 0.5)} A ${String(half() - 0.5)} ${String(half() - 0.5)} 0 0 1 ${String(props.x + props.side - 0.5)} ${String(props.y + half())} Z`}
            fill={props.colour}
          />
        </Match>
      </Switch>
    </g>
  );
};
