import { For } from "solid-js";

import type { SizedSymbolProps, SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/** The inner radius of a five-point star as a share of the outer radius. */
const STAR_INNER_SHARE = 0.382;

/** The points of a star in a square box, one point up (C3-NBP-019). */
function starPoints(x: number, y: number, size: number): string {
  const centre = size / 2;
  const outer = centre;
  const inner = outer * STAR_INNER_SHARE;
  const points: string[] = [];
  for (let corner = 0; corner < 10; corner += 1) {
    const radius = corner % 2 === 0 ? outer : inner;
    const angle = (-90 + corner * 36) * (Math.PI / 180);
    points.push(
      `${String(Math.round((x + centre + radius * Math.cos(angle)) * 100) / 100)},${String(Math.round((y + centre + radius * Math.sin(angle)) * 100) / 100)}`,
    );
  }
  return points.join(" ");
}

/** Props of {@link StarSymbol}. */
export interface StarSymbolProps extends SizedSymbolProps {
  /** `★` good, `☆` poor (C3-NBP-019). */
  readonly filled: boolean;
}

/** One quality star, filled or outline, in a square box of `size` px (C3-NBP-019). */
export const StarSymbol: Component<StarSymbolProps> = (props) => (
  <polygon
    data-symbol="star"
    data-filled={props.filled ? "true" : "false"}
    points={starPoints(props.x, props.y, props.size)}
    fill={props.filled ? props.colour : "none"}
    stroke={props.colour}
    stroke-width="1"
    stroke-linejoin="round"
  />
);

/** Props of {@link QualityStars}. */
export interface QualityStarsProps extends SizedSymbolProps {
  /** How many of the three stars are filled: 3 `★★★`, 2 `★★☆`, 0 `☆☆☆` (C3-NBP-019, C3-NBP-020). */
  readonly filled: number;
  /** The distance from the left edge of one star to the next. */
  readonly pitch: number;
}

const STAR_SLOTS: readonly number[] = [0, 1, 2];

/** The three quality stars of a result (C3-NBP-019). */
export const QualityStars: Component<QualityStarsProps> = (props) => (
  <g data-testid="nibp-stars" data-filled={props.filled}>
    <For each={STAR_SLOTS}>
      {(slot) => (
        <StarSymbol
          x={props.x + slot * props.pitch}
          y={props.y}
          size={props.size}
          colour={props.colour}
          filled={slot < props.filled}
        />
      )}
    </For>
  </g>
);

/** Props of {@link PointerSymbol}. */
export interface PointerSymbolProps extends SymbolProps {
  readonly width: number;
  readonly height: number;
}

/** The arrow `➜` left of the pressure scale, pointing right; `y` is its vertical centre (C3-NBP-002). */
export const PointerSymbol: Component<PointerSymbolProps> = (props) => {
  const shaft = (): number => props.height / 3;
  const headStart = (): number => props.x + props.width - props.height * 0.75;
  return (
    <polygon
      data-symbol="pointer"
      points={[
        `${String(props.x)},${String(props.y - shaft() / 2)}`,
        `${String(headStart())},${String(props.y - shaft() / 2)}`,
        `${String(headStart())},${String(props.y - props.height / 2)}`,
        `${String(props.x + props.width)},${String(props.y)}`,
        `${String(headStart())},${String(props.y + props.height / 2)}`,
        `${String(headStart())},${String(props.y + shaft() / 2)}`,
        `${String(props.x)},${String(props.y + shaft() / 2)}`,
      ].join(" ")}
      fill={props.colour}
    />
  );
};
