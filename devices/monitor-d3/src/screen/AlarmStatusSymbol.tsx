import { Match, Switch } from "solid-js";

import { ALARM_SYMBOL, ALARM_SYMBOL_RADIUS } from "./layout.js";
import { BoxRect } from "./Shapes.js";

import type { AlarmStatusKind } from "../alarm/alarm-areas.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

/** Props of {@link AlarmStatusSymbol}. */
export interface AlarmStatusSymbolProps {
  readonly kind: AlarmStatusKind;
  readonly colours: PaletteColours;
}

/** The alarm triangle, in a box of 34 x 34 px. */
const TRIANGLE_PATH = "M17 6 L30 28 L4 28 Z";
/** The bell, in the same box. */
const BELL_PATH =
  "M17 6 C12 6 10.5 10 10.5 14 L10.5 19 L7.5 23 L26.5 23 L23.5 19 L23.5 14 C23.5 10 22 6 17 6 Z M14 25.5 C14 27.5 15.5 28.5 17 28.5 C18.5 28.5 20 27.5 20 25.5";
/** The sound arcs left and right of the triangle of the pause symbol. */
const SOUND_ARCS_PATH = "M3 12 C1 15 1 19 3 22 M31 12 C33 15 33 19 31 22";
/** The return arrow inside the triangle of the reset symbol: an arc with an arrow head. */
const RETURN_ARROW_PATH = "M21 22 C21 17 13 17 13 22 M10.5 20 L13 23 L15.5 20";

/** Props of {@link GlyphPath}. */
interface GlyphPathProps {
  readonly d: string;
  readonly colour: string;
  readonly dash?: string;
}

/** A stroked glyph path in the glyph colour. */
const GlyphPath: Component<GlyphPathProps> = (props) => (
  <path
    d={props.d}
    fill="none"
    stroke={props.colour}
    stroke-width="2.4"
    stroke-linecap="round"
    stroke-linejoin="round"
    stroke-dasharray={props.dash}
  />
);

/** The large X of the alarm off and the audio off symbols. */
const CROSS_PATH = "M5 5 L29 29 M29 5 L5 29";
/** The dashed diagonal of the alarm pause symbol. */
const DIAGONAL_PATH = "M5 29 L29 5";

/**
 * The alarm status symbol (D3-SCR-024): a square of 34 x 34 px at x 235..268, y 6..39 with corners
 * rounded by 4 px in `alarmSymbolFill` and a white line glyph in `alarmSymbolGlyph`. Alarm off is a
 * triangle crossed by a large X, alarm pause a triangle with sound arcs crossed by a dashed diagonal,
 * audio off a bell crossed by a large X, alarm reset a triangle with a return arrow
 * (D3-SCR-116).
 */
export const AlarmStatusSymbol: Component<AlarmStatusSymbolProps> = (props) => (
  <g data-testid="alarm-status-symbol" data-symbol={props.kind}>
    <BoxRect
      box={ALARM_SYMBOL}
      fill={props.colours.alarmSymbolFill}
      radius={ALARM_SYMBOL_RADIUS}
      testId="alarm-status-fill"
    />
    <g transform={`translate(${String(ALARM_SYMBOL.left)} ${String(ALARM_SYMBOL.top)})`}>
      <Switch>
        <Match when={props.kind === "alarmOff"}>
          <GlyphPath d={TRIANGLE_PATH} colour={props.colours.alarmSymbolGlyph} />
          <GlyphPath d={CROSS_PATH} colour={props.colours.alarmSymbolGlyph} />
        </Match>
        <Match when={props.kind === "alarmPause"}>
          <GlyphPath d={TRIANGLE_PATH} colour={props.colours.alarmSymbolGlyph} />
          <GlyphPath d={SOUND_ARCS_PATH} colour={props.colours.alarmSymbolGlyph} />
          <GlyphPath d={DIAGONAL_PATH} colour={props.colours.alarmSymbolGlyph} dash="3 3" />
        </Match>
        <Match when={props.kind === "audioOff"}>
          <GlyphPath d={BELL_PATH} colour={props.colours.alarmSymbolGlyph} />
          <GlyphPath d={CROSS_PATH} colour={props.colours.alarmSymbolGlyph} />
        </Match>
        <Match when={props.kind === "alarmReset"}>
          <GlyphPath d={TRIANGLE_PATH} colour={props.colours.alarmSymbolGlyph} />
          <GlyphPath d={RETURN_ARROW_PATH} colour={props.colours.alarmSymbolGlyph} />
        </Match>
      </Switch>
    </g>
  </g>
);
