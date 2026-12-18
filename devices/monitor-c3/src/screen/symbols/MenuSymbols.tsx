import type { SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/** Props of {@link JogSymbol}. */
export interface JogSymbolProps extends SymbolProps {
  /** Drawn filled while the row is in edit (C3-SCR-051). */
  readonly filled: boolean;
  /** The colour of the dot in a filled symbol: the colour of the row. */
  readonly cutout: string;
  /** The side in px; {@link JOG_SYMBOL_SIDE_PX} by default, about 30 px before the instruction of the pacer panel (C3-PAC-013). */
  readonly sizePx?: number;
}

/** The side of the jog-dial symbol (C3-SCR-051). */
export const JOG_SYMBOL_SIDE_PX = 13;

/** The jog-dial symbol: a circle with a centre dot, 13 px (C3-SCR-051, C3-MSG-007). */
export const JogSymbol: Component<JogSymbolProps> = (props) => {
  const side = (): number => props.sizePx ?? JOG_SYMBOL_SIDE_PX;
  return (
    <g data-symbol="jog" data-filled={props.filled ? "true" : "false"}>
      <circle
        cx={props.x + side() / 2}
        cy={props.y + side() / 2}
        r={(side() - 1) / 2}
        fill={props.filled ? props.colour : "none"}
        stroke={props.colour}
        stroke-width="1"
      />
      <circle
        cx={props.x + side() / 2}
        cy={props.y + side() / 2}
        r={(2 * side()) / JOG_SYMBOL_SIDE_PX}
        fill={props.filled ? props.cutout : props.colour}
      />
    </g>
  );
};

/** Which way a softkey arrow points. */
export type ArrowDirection = "right" | "left";

/** Props of {@link ArrowSymbol}. */
export interface ArrowSymbolProps extends SymbolProps {
  readonly direction: ArrowDirection;
}

/** The size of a softkey arrow (`➔`, `⬅` of the code entry, C3-PWR-082). */
export const ARROW_SIZE = { width: 14, height: 9 } as const;

/** A softkey arrow, drawn as a shape so that it does not depend on a glyph of the font. */
export const ArrowSymbol: Component<ArrowSymbolProps> = (props) => {
  const points = (): string => {
    const base: readonly (readonly [number, number])[] = [
      [0, 3],
      [8, 3],
      [8, 0],
      [14, 4.5],
      [8, 9],
      [8, 6],
      [0, 6],
    ];
    return base
      .map(([dx, dy]) => {
        const px = props.direction === "right" ? dx : ARROW_SIZE.width - dx;
        return `${String(props.x + px)},${String(props.y + dy)}`;
      })
      .join(" ");
  };
  return <polygon data-symbol={`arrow-${props.direction}`} points={points()} fill={props.colour} />;
};
