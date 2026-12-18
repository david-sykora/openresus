import { heightOf, widthOf } from "./layout.js";

import type { Box, CornerRadii } from "./layout.js";
import type { Component } from "solid-js";

/** Props of {@link BoxRect}. */
export interface BoxRectProps {
  readonly box: Box;
  readonly fill: string;
  /** The corner radius in px. */
  readonly radius?: number;
  readonly testId?: string;
}

/** A filled rectangle that covers exactly the pixels of a box, both edges included (02 "Conventions"). */
export const BoxRect: Component<BoxRectProps> = (props) => (
  <rect
    x={props.box.left}
    y={props.box.top}
    width={widthOf(props.box)}
    height={heightOf(props.box)}
    rx={props.radius}
    fill={props.fill}
    data-testid={props.testId}
  />
);

/** Props of {@link BoxOutline}. */
export interface BoxOutlineProps {
  readonly box: Box;
  /** The stroke colour. */
  readonly colour: string;
  /** The stroke width in px; the outline lies inside the box. */
  readonly widthPx: number;
  readonly radius?: number;
  readonly testId?: string;
}

/** An outline whose outer edge is the edge of a box: the stroke lies inside the box. */
export const BoxOutline: Component<BoxOutlineProps> = (props) => (
  <rect
    x={props.box.left + props.widthPx / 2}
    y={props.box.top + props.widthPx / 2}
    width={widthOf(props.box) - props.widthPx}
    height={heightOf(props.box) - props.widthPx}
    rx={props.radius}
    fill="none"
    stroke={props.colour}
    stroke-width={props.widthPx}
    data-testid={props.testId}
  />
);

/**
 * The outline of a box with its top and bottom corners rounded by different radii, as an SVG path:
 * the box shrunk by `inset` on every side, a radius that the inset eats up shrunk with it (an outline
 * that lies inside the box has the radius of the outer edge less half its width).
 *
 * @param box - The box; both its edges count (02 "Conventions").
 * @param radii - The radii of the top and the bottom corners in px, 0 for square corners.
 * @param inset - The distance of the path from the edge of the box, in px.
 * @returns The `d` attribute, a closed path.
 */
export function cornerPathOf(box: Box, radii: CornerRadii, inset: number): string {
  const left = box.left + inset;
  const top = box.top + inset;
  const right = box.right + 1 - inset;
  const bottom = box.bottom + 1 - inset;
  const upper = Math.max(0, radii.top - inset);
  const low = Math.max(0, radii.bottom - inset);
  const corner = (radius: number, x: number, y: number): string =>
    radius > 0 ? ` A${String(radius)} ${String(radius)} 0 0 1 ${String(x)} ${String(y)}` : "";
  return [
    `M${String(left)} ${String(top + upper)}`,
    corner(upper, left + upper, top),
    ` H${String(right - upper)}`,
    corner(upper, right, top + upper),
    ` V${String(bottom - low)}`,
    corner(low, right - low, bottom),
    ` H${String(left + low)}`,
    corner(low, left, bottom - low),
    " Z",
  ].join("");
}

/** Props of {@link CornerRect}. */
export interface CornerRectProps {
  readonly box: Box;
  readonly fill: string;
  readonly radii: CornerRadii;
  readonly testId?: string;
}

/** A filled shape that covers the pixels of a box with its top and bottom corners rounded by their own radii. */
export const CornerRect: Component<CornerRectProps> = (props) => (
  <path d={cornerPathOf(props.box, props.radii, 0)} fill={props.fill} data-testid={props.testId} />
);

/** Props of {@link CornerOutline}. */
export interface CornerOutlineProps {
  readonly box: Box;
  readonly colour: string;
  /** The stroke width in px; the outline lies inside the box. */
  readonly widthPx: number;
  readonly radii: CornerRadii;
  readonly testId?: string;
}

/** An outline that follows the shape of {@link CornerRect}: its outer edge is the edge of the box and the stroke lies inside it. */
export const CornerOutline: Component<CornerOutlineProps> = (props) => (
  <path
    d={cornerPathOf(props.box, props.radii, props.widthPx / 2)}
    fill="none"
    stroke={props.colour}
    stroke-width={props.widthPx}
    data-testid={props.testId}
  />
);
