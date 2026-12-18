import { Match, Switch } from "solid-js";

import { PersonGlyph } from "./PanelSymbols.js";
import { SCREEN_THEME } from "./theme.js";

import type { ControlIcon } from "../menus/menu-definition.js";
import type { Component } from "solid-js";

/** Props of the glyphs: the top-left corner of the icon and its colour. */
export interface GlyphProps {
  readonly x: number;
  readonly y: number;
  readonly colour: string;
}

/** The stopwatch left of the label `NIBP`/`Auto` (B8-NBP-070, OQ-1451): a solid disc with a cut-out hand and a stem on top, in its own 20 x 24 px box ({@link STOPWATCH_ICON}). */
export const StopwatchGlyph: Component<GlyphProps> = (props) => (
  <g
    data-testid="control-icon"
    data-icon="stopwatch"
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    fill={props.colour}
  >
    <circle cx="10" cy="14" r="10" />
    <rect x="7" y="0" width="6" height="3" />
    <rect x="9" y="8" width="2" height="7" fill={SCREEN_THEME.panelFill} />
  </g>
);

/** The cuff left of `Start Manual NIBP` (B8-NBP-070, OQ-1451): a band with two bars, a hose and a bulb, in its own 33 x 22 px box ({@link CUFF_ICON}). */
export const CuffGlyph: Component<GlyphProps> = (props) => (
  <g
    data-testid="control-icon"
    data-icon="cuff"
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    fill={props.colour}
  >
    <rect x="0" y="0" width="22" height="22" />
    <rect x="3" y="3" width="16" height="16" fill={SCREEN_THEME.panelFill} />
    <rect x="8" y="3" width="2" height="16" />
    <rect x="13" y="3" width="2" height="16" />
    <rect x="22" y="10" width="5" height="2" />
    <circle cx="30" cy="11" r="3" />
  </g>
);

/** Props of {@link ControlIconGlyph}. */
export interface ControlIconProps extends GlyphProps {
  readonly icon: ControlIcon;
}

/** The icon of a control by its id, left of the control (B8-SCR-072). */
export const ControlIconGlyph: Component<ControlIconProps> = (props) => (
  <Switch>
    <Match when={props.icon === "person"}>
      <PersonGlyph x={props.x} y={props.y} colour={props.colour} />
    </Match>
    <Match when={props.icon === "stopwatch"}>
      <StopwatchGlyph x={props.x} y={props.y} colour={props.colour} />
    </Match>
    <Match when={props.icon === "cuff"}>
      <CuffGlyph x={props.x} y={props.y} colour={props.colour} />
    </Match>
  </Switch>
);

/** The pale asterisk after the label of `Cuff Size`: three strokes in a 5 x 7 px box ({@link ASTERISK_ICON}; B8-NBP-070, OQ-1451). */
export const AsteriskGlyph: Component<GlyphProps> = (props) => (
  <g
    data-testid="control-asterisk"
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    stroke={props.colour}
    stroke-width="1.2"
  >
    <line x1="2.5" y1="0" x2="2.5" y2="7" />
    <line x1="0" y1="1.75" x2="5" y2="5.25" />
    <line x1="0" y1="5.25" x2="5" y2="1.75" />
  </g>
);
