import { For } from "solid-js";

import { HEART_BOX } from "./layout.js";
import { TILE_COLOURS } from "./theme.js";
import { BELL, BELL_CROSS_WIDTH, VALUE_DASHES } from "./vital-layout.js";

import type { Component } from "solid-js";

/** Outline of the alarm bell in its 14 x 14 px box (L15-SCR-021). */
const BELL_PATH =
  "M7,0 L7,1.5 C4,2 3,4 3,7 L3,10 L1,12 L13,12 L11,10 L11,7 C11,4 10,2 7,1.5 Z M7,12.5 m-1.5,0 a1.5,1.5 0 1,0 3,0 a1.5,1.5 0 1,0 -3,0";

/** Outline of the heart in its 17 x 13 px box (L15-SCR-010). */
const HEART_PATH =
  "M8.5,13 L1.2,6 C-1,3.4 0.4,0 3.6,0 C5.6,0 7.4,1.2 8.5,2.8 C9.6,1.2 11.4,0 13.4,0 C16.6,0 18,3.4 15.8,6 Z";

/** Props of {@link Bell}. */
export interface BellProps {
  /** Top of the bell in screen px. */
  readonly y: number;
  /** Colour of the bell: the colour of the area. */
  readonly fill: string;
}

/** The alarm bell with the red cross: alarms are off (L15-SCR-021). */
export const Bell: Component<BellProps> = (props) => (
  <g transform={`translate(${String(BELL.x)} ${String(props.y)})`} data-testid="bell">
    <path d={BELL_PATH} fill={props.fill} />
    <path
      d={`M0,0 L${String(BELL.width)},${String(BELL.height)} M${String(BELL.width)},0 L0,${String(BELL.height)}`}
      stroke={TILE_COLOURS.bellCross}
      stroke-width={String(BELL_CROSS_WIDTH)}
      fill="none"
    />
  </g>
);

/** Props of {@link ValueDashes}. */
export interface ValueDashesProps {
  /** Baseline of the digits the dashes stand for. */
  readonly baseline: number;
  /** Digit height in px: the dashes sit at the mid height. */
  readonly digitHeight: number;
  readonly fill: string;
}

/** Three bars at the digit mid height, right aligned at x 117 (L15-SCR-091). */
export const ValueDashes: Component<ValueDashesProps> = (props) => {
  const pitch = VALUE_DASHES.barWidth + VALUE_DASHES.gap;
  const left = VALUE_DASHES.right - (VALUE_DASHES.count * pitch - VALUE_DASHES.gap);
  const xs = Array.from({ length: VALUE_DASHES.count }, (_, index) => left + index * pitch);
  const y = (): number => props.baseline - props.digitHeight / 2 - VALUE_DASHES.barHeight / 2;
  return (
    <g data-testid="value-dashes">
      <For each={xs}>
        {(x) => (
          <rect
            x={x}
            y={y()}
            width={VALUE_DASHES.barWidth}
            height={VALUE_DASHES.barHeight}
            fill={props.fill}
          />
        )}
      </For>
    </g>
  );
};

/** Props of {@link HeartSymbol}. */
export interface HeartSymbolProps {
  readonly fill: string;
}

/** The filled heart above the HR value (L15-SCR-010). */
export const HeartSymbol: Component<HeartSymbolProps> = (props) => (
  <path
    d={HEART_PATH}
    transform={`translate(${String(HEART_BOX.x)} ${String(HEART_BOX.y)})`}
    fill={props.fill}
    data-testid="heart"
  />
);
