import { Show } from "solid-js";

import { filledStarsOf, meanText, pressureText } from "./nibp-view-text.js";
import { ScreenText } from "./ScreenText.js";
import { QualityStars } from "./symbols/NibpSymbols.js";
import { baselineOf } from "./typography.js";

import type { NibpResult } from "../nibp/nibp-model.js";
import type { PixelRect } from "./geometry.js";
import type { Component } from "solid-js";

/**
 * What the NIBP field shows (C3-NBP-018, C3-NBP-010, C3-NBP-016, C3-NBP-024): the result or the
 * dashes, the countdown in the interval mode and the R-wave indicator.
 */
export interface NibpFieldView {
  /** The result; `undefined` before the first one and after a failure shows `--/--`, `(--)` and `☆☆☆`. */
  readonly result: NibpResult | undefined;
  /** The countdown `MM:SS` or `--:--` while the interval mode is selected. */
  readonly countdown: string | undefined;
  /** The text of the framed R-wave indicator while it is active; `undefined` hides it. */
  readonly rWave: string | undefined;
}

/** The NIBP field before the first result: the dashes and three outline stars (C3-NBP-018). */
export const NO_NIBP_RESULT: NibpFieldView = {
  result: undefined,
  countdown: undefined,
  rWave: undefined,
};

/**
 * The anatomy of the NIBP field, offsets from the top-left pixel of the field (C3-SCR-023,
 * C3-SCR-032): `<sys>/<dia>` 14 px digits centred on x +73 at y +6..+19, the MAP in parentheses
 * from x +48 at y +25, three stars of 11 px at x +84..+122, y +27..+37, the countdown between the
 * label and the unit, and the framed R-wave indicator of 31 x 7 px below the stars (OQ-765).
 */
const NIBP_ANATOMY = {
  pressureX: 73,
  pressureCapTop: 6,
  mapX: 48,
  mapCapTop: 25,
  starsX: 84,
  starsY: 27,
  starSize: 11,
  starPitch: 13.5,
  countdownX: 3,
  countdownCapTop: 20,
  indicator: { x: 90, y: 39, width: 31, height: 7 },
} as const;

/** Props of {@link NibpFieldValue}. */
export interface NibpFieldValueProps {
  readonly rect: PixelRect;
  readonly colour: string;
  readonly nibp: NibpFieldView;
}

/** Props of {@link RWaveFrame}. */
interface RWaveFrameProps {
  readonly rect: PixelRect;
  readonly colour: string;
  readonly text: string;
}

/** The frame and the text of the R-wave indicator. */
const RWaveFrame: Component<RWaveFrameProps> = (props) => (
  <g data-testid="nibp-field-indicator">
    <rect
      x={props.rect.x + NIBP_ANATOMY.indicator.x + 0.5}
      y={props.rect.y + NIBP_ANATOMY.indicator.y + 0.5}
      width={NIBP_ANATOMY.indicator.width - 1}
      height={NIBP_ANATOMY.indicator.height - 1}
      fill="none"
      stroke={props.colour}
      stroke-width="1"
    />
    <ScreenText
      textClass="nibpFieldIndicator"
      anchor="middle"
      x={props.rect.x + NIBP_ANATOMY.indicator.x + NIBP_ANATOMY.indicator.width / 2}
      y={baselineOf(props.rect.y + NIBP_ANATOMY.indicator.y + 1, "nibpFieldIndicator")}
      fill={props.colour}
    >
      {props.text}
    </ScreenText>
  </g>
);

/** The NIBP field: `<sys>/<dia>`, `(<MAP>)`, the stars, and the dashes without a result (C3-NBP-018). */
export const NibpFieldValue: Component<NibpFieldValueProps> = (props) => (
  <g data-testid={props.nibp.result === undefined ? "nibp-no-value" : "nibp-value"}>
    <ScreenText
      textClass="bigValue"
      anchor="middle"
      x={props.rect.x + NIBP_ANATOMY.pressureX}
      y={baselineOf(props.rect.y + NIBP_ANATOMY.pressureCapTop, "bigValue")}
      fill={props.colour}
    >
      {pressureText(props.nibp.result, false)}
    </ScreenText>
    <ScreenText
      textClass="bigValue"
      x={props.rect.x + NIBP_ANATOMY.mapX}
      y={baselineOf(props.rect.y + NIBP_ANATOMY.mapCapTop, "bigValue")}
      fill={props.colour}
    >
      {meanText(props.nibp.result)}
    </ScreenText>
    <QualityStars
      x={props.rect.x + NIBP_ANATOMY.starsX}
      y={props.rect.y + NIBP_ANATOMY.starsY}
      size={NIBP_ANATOMY.starSize}
      pitch={NIBP_ANATOMY.starPitch}
      colour={props.colour}
      filled={filledStarsOf(props.nibp.result)}
    />
    <Show when={props.nibp.countdown}>
      {(countdown) => (
        <ScreenText
          textClass="label"
          x={props.rect.x + NIBP_ANATOMY.countdownX}
          y={baselineOf(props.rect.y + NIBP_ANATOMY.countdownCapTop, "label")}
          fill={props.colour}
        >
          {countdown()}
        </ScreenText>
      )}
    </Show>
    <Show when={props.nibp.rWave}>
      {(text) => <RWaveFrame rect={props.rect} colour={props.colour} text={text()} />}
    </Show>
  </g>
);
