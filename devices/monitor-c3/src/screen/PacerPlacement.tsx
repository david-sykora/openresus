import { entryOf } from "../lookup.js";
import { PLACEMENT_WINDOW } from "./pacer-layout.js";
import { PACER_THEME } from "./pacer-theme.js";
import { SCREEN_THEME } from "./theme.js";

import type { PlacementPalette } from "./pacer-theme.js";
import type { PaletteName } from "./theme.js";
import type { Component } from "solid-js";

/**
 * The drawing is laid out in the window: the x of the middle line of the front view of the torso
 * with the front pad, the x of the middle line of the back view with the spine and the rear pad,
 * and the height of the window (C3-PAC-004). Both views are line drawings.
 */
const FRONT_X = 100;
const BACK_X = 300;

/** The id of the hatching of the rear pad in the picture. */
const HATCH_ID = "pacer-rear-pad-hatch";

/** The outline of an upper torso whose middle line stands at `centre`: the neck, the shoulders and the sides down to the bottom of the window. */
function torsoPath(centre: number): string {
  const left = `M${String(centre - 14)},1 L${String(centre - 14)},22 C${String(centre - 40)},26 ${String(centre - 68)},34 ${String(centre - 72)},60 L${String(centre - 72)},227`;
  const right = `M${String(centre + 14)},1 L${String(centre + 14)},22 C${String(centre + 40)},26 ${String(centre + 68)},34 ${String(centre + 72)},60 L${String(centre + 72)},227`;
  return `${left} ${right}`;
}

/** The collarbones and the sternum of the front view. */
function chestPath(centre: number): string {
  const x = (offset: number): string => String(centre + offset);
  return `M${x(0)},40 L${x(0)},150 M${x(0)},40 C${x(-20)},36 ${x(-40)},38 ${x(-58)},46 M${x(0)},40 C${x(20)},36 ${x(40)},38 ${x(58)},46`;
}

/** Props of {@link PlacementDrawing}. */
interface PlacementDrawingProps {
  readonly colours: PlacementPalette;
}

/** The two views, the pads and the dashed cable, in the coordinates of the window. */
const PlacementDrawing: Component<PlacementDrawingProps> = (props) => (
  <g
    data-testid="pacer-placement-drawing"
    fill="none"
    stroke={props.colours.lines}
    stroke-width="1"
  >
    <defs>
      <pattern id={HATCH_ID} patternUnits="userSpaceOnUse" width="6" height="6">
        <rect width="6" height="6" fill={props.colours.window} stroke="none" />
        <path d="M0,6 L6,0" stroke={props.colours.rearPad} stroke-width="1.5" />
      </pattern>
    </defs>
    <path d={torsoPath(FRONT_X)} />
    <path d={chestPath(FRONT_X)} />
    <path d={torsoPath(BACK_X)} />
    <path d={`M${String(BACK_X)},24 L${String(BACK_X)},227`} />
    <ellipse cx={BACK_X - 34} cy="70" rx="20" ry="26" />
    <ellipse cx={BACK_X + 34} cy="70" rx="20" ry="26" />
    <rect
      data-testid="pacer-front-pad"
      x={FRONT_X + 6}
      y="96"
      width="46"
      height="56"
      rx="8"
      fill={props.colours.frontPad}
    />
    <rect
      data-testid="pacer-rear-pad"
      x={BACK_X - 52}
      y="108"
      width="40"
      height="56"
      rx="8"
      fill={`url(#${HATCH_ID})`}
      stroke={props.colours.rearPad}
    />
    <path
      data-testid="pacer-cable"
      d={`M${String(FRONT_X + 52)},124 C${String(FRONT_X + 90)},170 ${String(BACK_X - 90)},170 ${String(BACK_X - 52)},136`}
      stroke-dasharray="6 4"
    />
  </g>
);

/** Props of {@link PacerPlacement}. */
export interface PacerPlacementProps {
  readonly palette: PaletteName;
}

/**
 * The picture of the recommended electrode placement (C3-PAC-003, C3-PAC-004): a window of
 * 400 x 229 px at x 121..520, y 160..388 with a 1 px frame in the panel colour, an upper torso
 * with the front pad (red, filled) at the lower third of the sternum, the rear pad (blue, hatched)
 * beside the spine below the left shoulder blade and a dashed cable line between them, in the
 * colours of the palette (C3-PAC-083). The window stands over the bottom of curve field 1, curve
 * field 2 and the panel above the divider; the instruction line and the softkey line are drawn
 * by their own components.
 */
export const PacerPlacement: Component<PacerPlacementProps> = (props) => {
  const colours = (): PlacementPalette => entryOf(PACER_THEME, props.palette).placement;
  const frame = (): string => entryOf(SCREEN_THEME, props.palette).pacerFill;
  return (
    <g data-testid="pacer-placement">
      <rect
        data-testid="pacer-placement-window"
        x={PLACEMENT_WINDOW.x + 0.5}
        y={PLACEMENT_WINDOW.y + 0.5}
        width={PLACEMENT_WINDOW.width - 1}
        height={PLACEMENT_WINDOW.height - 1}
        fill={colours().window}
        stroke={frame()}
        stroke-width="1"
      />
      <g transform={`translate(${String(PLACEMENT_WINDOW.x)} ${String(PLACEMENT_WINDOW.y)})`}>
        <PlacementDrawing colours={colours()} />
      </g>
    </g>
  );
};
