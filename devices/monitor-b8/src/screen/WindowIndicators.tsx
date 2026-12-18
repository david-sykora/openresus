import { For, Show } from "solid-js";

import { ScreenText } from "./ScreenText.js";
import { BeatHeart, SignalStar } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES } from "./typography.js";
import {
  HR_HEART,
  SOURCE_LABEL_ABOVE_BASELINE_PX,
  SOURCE_LABEL_LEFT_PX,
  SPO2_HEART_LEFT_PX,
  STARS_FIRST_TOP_BELOW_DIGITS_PX,
  STARS_LEFT_PX,
  STARS_PITCH_PX,
  STAR_POSITIONS,
  mainValueCapTop,
} from "./window-layout.js";

import type { HrBody, Spo2Body, WindowView } from "./windows.js";
import type { Component } from "solid-js";

/** Props of the indicators of a window. */
interface IndicatorProps<TBody> {
  readonly view: WindowView;
  readonly body: TBody;
}

/** The first row of the digits of the main value of the HR or the SpO2 window (B8-SCR-119). */
function digitsTop(view: WindowView, id: "hr" | "spo2"): number {
  return mainValueCapTop(id, view.box.height, TYPE_CLASSES.valueXL.capPx);
}

/**
 * The source label `ECG` or `Pleth` at +23 with its baseline 3 px above the baseline of the digits,
 * and the red beat heart under the right end of the limits while the source gives beats
 * (B8-SCR-119, B8-ECG-020, B8-ECG-027, OQ-1369).
 */
export const HrIndicators: Component<IndicatorProps<HrBody>> = (props) => (
  <>
    <ScreenText
      typeClass="winLabel"
      x={SOURCE_LABEL_LEFT_PX}
      y={digitsTop(props.view, "hr") + TYPE_CLASSES.valueXL.capPx - SOURCE_LABEL_ABOVE_BASELINE_PX}
      fill={SCREEN_THEME[props.view.colour]}
      testId="window-source"
    >
      {props.body.source}
    </ScreenText>
    <Show when={props.body.heart}>
      <BeatHeart x={HR_HEART.left} y={HR_HEART.top} colour={SCREEN_THEME.beatHeart} />
    </Show>
  </>
);

/** The top of the signal asterisk at a position, 0 the highest: 48 px below the top of the digits, 17.5 px apart, rounded half up (B8-SCR-119). */
function starTop(digitTop: number, position: number): number {
  return digitTop + STARS_FIRST_TOP_BELOW_DIGITS_PX + Math.round(position * STARS_PITCH_PX);
}

/**
 * The signal indicator of the SpO2 window: three vector asterisks of 8 x 8 px at +51, stacked
 * vertically and filled from the bottom (B8-SPO-001, B8-SPO-004, B8-SCR-119), and the beat heart
 * of the pleth at +8 level with the top of the digits while the pleth gives beats (B8-ECG-027,
 * OQ-1438).
 */
export const Spo2Indicators: Component<IndicatorProps<Spo2Body>> = (props) => {
  const positions = Array.from({ length: STAR_POSITIONS }, (_unused, index) => index);
  return (
    <>
      <g data-testid="signal-indicator" data-stars={props.body.stars}>
        <For each={positions}>
          {(position) => (
            <Show when={position >= STAR_POSITIONS - props.body.stars}>
              <SignalStar
                x={STARS_LEFT_PX}
                y={starTop(digitsTop(props.view, "spo2"), position)}
                colour={SCREEN_THEME[props.view.colour]}
              />
            </Show>
          )}
        </For>
      </g>
      <Show when={props.body.heart}>
        <BeatHeart
          x={SPO2_HEART_LEFT_PX}
          y={digitsTop(props.view, "spo2")}
          colour={SCREEN_THEME.beatHeart}
        />
      </Show>
    </>
  );
};
