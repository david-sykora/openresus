import { Index, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import { ALARM_OFF_OUTLINE_PX, ALARM_OFF_SIZE, ALARM_OFF_STROKE_PX } from "./block-layout.js";
import {
  BATTERY_BODY,
  BATTERY_OUTLINE_PX,
  BATTERY_SEGMENTS_BOTTOM,
  BATTERY_SEGMENTS_LEFT,
  BATTERY_SEGMENTS_TOP,
  BATTERY_SEGMENT_GAP,
  BATTERY_SEGMENT_WIDTH,
  BATTERY_TERMINAL,
  PACED_HEART_OFFSET,
  PACED_HEART_SCALE,
  PACED_OUTLINE_PX,
  PACED_RADIUS,
  PACED_SYMBOL,
  boxOf,
} from "./layout.js";
import { BoxOutline, BoxRect } from "./Shapes.js";

import type { BatterySymbol as BatterySymbolState } from "../power/battery.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

/** The outline of the heart in a box of 23 x 18 px (D3-SCR-045). */
export const HEART_PATH =
  "M11.5 17.5 C4 12 0.5 9 0.5 5.5 C0.5 2.5 3 0.5 6 0.5 C8.5 0.5 10.5 2 11.5 4 C12.5 2 14.5 0.5 17 0.5 C20 0.5 22.5 2.5 22.5 5.5 C22.5 9 19 12 11.5 17.5 Z";

/** The number of segments of a battery symbol state (D3-PWR-043): none for `empty` and `absent`, one to five for the levels. */
const SEGMENTS_BY_SYMBOL: Readonly<Record<BatterySymbolState, number>> = {
  absent: 0,
  empty: 0,
  level1: 1,
  level2: 2,
  level3: 3,
  level4: 4,
  level5: 5,
};

/**
 * How many segments a battery symbol state fills.
 *
 * @param symbol - The state.
 * @returns 0 to 5.
 */
export function segmentCountOf(symbol: BatterySymbolState): number {
  return entryOf(SEGMENTS_BY_SYMBOL, symbol);
}

/** Props of {@link BatterySymbol}. */
export interface BatterySymbolProps {
  readonly symbol: BatterySymbolState;
  readonly colours: PaletteColours;
}

/**
 * The battery symbol (D3-SCR-028, D3-PWR-043): a 2 px outline of the body x 747..792, y 13..32, the
 * terminal x 793..797, y 18..27, up to five segments of 6 px with 2 px gaps from the left in
 * `batteryFill`; `absent` adds the two diagonals of the body. A vector drawing (D3-SCR-116).
 */
export const BatterySymbol: Component<BatterySymbolProps> = (props) => {
  const filled = (): readonly number[] =>
    Array.from({ length: segmentCountOf(props.symbol) }, (_unused, index) => index);
  return (
    <g data-testid="battery" data-symbol={props.symbol}>
      <BoxOutline
        box={BATTERY_BODY}
        colour={props.colours.batteryOutline}
        widthPx={BATTERY_OUTLINE_PX}
        testId="battery-body"
      />
      <BoxRect
        box={BATTERY_TERMINAL}
        fill={props.colours.batteryOutline}
        testId="battery-terminal"
      />
      <Index each={filled()}>
        {(index) => (
          <BoxRect
            box={boxOf(
              BATTERY_SEGMENTS_LEFT + index() * (BATTERY_SEGMENT_WIDTH + BATTERY_SEGMENT_GAP),
              BATTERY_SEGMENTS_TOP,
              BATTERY_SEGMENTS_LEFT +
                index() * (BATTERY_SEGMENT_WIDTH + BATTERY_SEGMENT_GAP) +
                BATTERY_SEGMENT_WIDTH -
                1,
              BATTERY_SEGMENTS_BOTTOM,
            )}
            fill={props.colours.batteryFill}
            testId="battery-segment"
          />
        )}
      </Index>
      <Show when={props.symbol === "absent"}>
        <line
          x1={BATTERY_BODY.left}
          y1={BATTERY_BODY.top}
          x2={BATTERY_BODY.right + 1}
          y2={BATTERY_BODY.bottom + 1}
          stroke={props.colours.batteryOutline}
          stroke-width={BATTERY_OUTLINE_PX}
          data-testid="battery-diagonal"
        />
        <line
          x1={BATTERY_BODY.left}
          y1={BATTERY_BODY.bottom + 1}
          x2={BATTERY_BODY.right + 1}
          y2={BATTERY_BODY.top}
          stroke={props.colours.batteryOutline}
          stroke-width={BATTERY_OUTLINE_PX}
          data-testid="battery-diagonal"
        />
      </Show>
    </g>
  );
};

/** Props of {@link PacedSymbol}. */
export interface PacedSymbolProps {
  readonly colours: PaletteColours;
}

/** The paced symbol (D3-SCR-022): a pacemaker can outlined in `text` with a red `heart` inside, x 82..101, y 2..19. */
export const PacedSymbol: Component<PacedSymbolProps> = (props) => (
  <g data-testid="paced-symbol">
    <BoxOutline
      box={PACED_SYMBOL}
      colour={props.colours.text}
      widthPx={PACED_OUTLINE_PX}
      radius={PACED_RADIUS}
      testId="paced-can"
    />
    <path
      d={HEART_PATH}
      transform={`translate(${String(PACED_SYMBOL.left + PACED_HEART_OFFSET)} ${String(PACED_SYMBOL.top + PACED_HEART_OFFSET)}) scale(${String(PACED_HEART_SCALE)})`}
      fill={props.colours.heart}
      data-testid="paced-heart"
    />
  </g>
);

/** Props of {@link HeartSymbol}. */
export interface HeartSymbolProps {
  /** The top-left corner of the 23 x 18 px heart. */
  readonly x: number;
  readonly y: number;
  readonly colours: PaletteColours;
}

/** The heart of an `ecgBlock` (D3-SCR-045): a filled heart of about 23 x 18 px in `heart`. */
export const HeartSymbol: Component<HeartSymbolProps> = (props) => (
  <path
    d={HEART_PATH}
    transform={`translate(${String(props.x)} ${String(props.y)})`}
    fill={props.colours.heart}
    data-testid="heart"
  />
);

/** The outline of a triangle in a box of 18 x 18 px, inset by half the outline width so the stroke stays inside the box. */
const TRIANGLE_PATH = "M9 0.75 L17.25 17.25 L0.75 17.25 Z";

/** The corners of the two crossing strokes in the box of 18 x 18 px: 1.5 px inside its corners. */
const STROKE_NEAR = 1.5;
const STROKE_FAR = ALARM_OFF_SIZE - STROKE_NEAR;

/** Props of {@link AlarmOffMark}. */
export interface AlarmOffMarkProps {
  /** The top-left corner of the 18 x 18 px mark. */
  readonly x: number;
  readonly y: number;
  readonly colours: PaletteColours;
}

/**
 * The alarm-off mark of a block (D3-SCR-043): an 18 x 18 px triangle outline 1.5 px wide in
 * `alarmOffCross` with two crossing strokes 3 px wide in `text` over it.
 */
export const AlarmOffMark: Component<AlarmOffMarkProps> = (props) => (
  <g data-testid="alarm-off-mark" transform={`translate(${String(props.x)} ${String(props.y)})`}>
    <path
      d={TRIANGLE_PATH}
      fill="none"
      stroke={props.colours.alarmOffCross}
      stroke-width={ALARM_OFF_OUTLINE_PX}
      stroke-linejoin="round"
      data-testid="alarm-off-triangle"
    />
    <line
      x1={STROKE_NEAR}
      y1={STROKE_NEAR}
      x2={STROKE_FAR}
      y2={STROKE_FAR}
      stroke={props.colours.text}
      stroke-width={ALARM_OFF_STROKE_PX}
      data-testid="alarm-off-stroke"
    />
    <line
      x1={STROKE_FAR}
      y1={STROKE_NEAR}
      x2={STROKE_NEAR}
      y2={STROKE_FAR}
      stroke={props.colours.text}
      stroke-width={ALARM_OFF_STROKE_PX}
      data-testid="alarm-off-stroke"
    />
  </g>
);
