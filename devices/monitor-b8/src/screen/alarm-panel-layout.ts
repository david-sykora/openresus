import { entryOf } from "../lookup.js";

import type { LimitField } from "../alarm/alarm-settings.js";
import type { ScreenBox } from "./layout.js";
import type { ScreenPalette } from "./theme.js";

/**
 * The drawing of the alarm controls inside their boxes (B8-ALM-163, B8-ALM-164, B8-ALM-182, OQ-1479,
 * OQ-1482): the parts of a bar and of a scale, as named constants (UI-03). The boxes themselves
 * (their size and place) are set by the pages in `menus/alarm-geometry.ts`.
 */

/**
 * A bar is a card (B8-ALM-163, OQ-1479): the label key takes the top 40 px, under it lies a black
 * column of the card's width; the high limit stands in its top 28 px and the low limit in its bottom
 * 28 px, each set off by a 1 px divider in `panelLine`; between the dividers the line of the value
 * is 3 px high and inset 4 px on each side.
 */
export const BAR_PARTS = {
  labelHeight: 40,
  limitHeight: 28,
  dividerHeight: 1,
  lineInset: 4,
  lineHeight: 3,
  /** The two lines of a label are 15 px apart. */
  labelPitch: 15,
  /** A label keeps 4 px from the edges of the bar. */
  labelMargin: 4,
} as const;

/** The bell of a volume spinner is 22 x 24 px, its centre 48 px left of the spinner (x 395 for the spinner at x 443) and centred on its height (B8-ALM-169). */
export const AUDIO_BELL = { width: 22, height: 24, centreOffset: 48 } as const;

/** A scale: the black bar is 30 px wide with the numbers 6 px left of it and the unit 6 px right of its top (B8-ALM-182). */
export const SCALE_PARTS = {
  trackWidth: 30,
  numberGap: 6,
  unitGap: 6,
  /** The line of the marker reaches 4 px beyond the bar and is 3 px high. */
  lineOverhang: 4,
  lineHeight: 3,
} as const;

/** The palette entry of the parameter of an alarm, for the line of the value (B8-SCR-038, B8-SCR-094). */
const PARAMETER_COLOURS: Readonly<Record<LimitField, keyof ScreenPalette>> = {
  hr: "ecg",
  hrCritical: "ecg",
  spo2: "spo2",
  spo2Critical: "spo2",
  prSpo2: "spo2",
  nibpSys: "nibp",
  nibpMean: "nibp",
  nibpDia: "nibp",
  etco2: "co2",
  rrCo2: "co2",
  t1: "temp",
};

/**
 * The palette entry of the colour of an alarm's parameter.
 *
 * @param field - The parameter alarm.
 * @returns `ecg`, `spo2`, `nibp`, `co2` or `temp`.
 */
export function parameterColourOf(field: LimitField): keyof ScreenPalette {
  return entryOf(PARAMETER_COLOURS, field);
}

/**
 * The height of the line of a value from the bottom of a scale: 0 at the lowest value of the range,
 * 1 at the highest; a value outside the range stays at the end.
 *
 * @param value - The displayed value.
 * @param min - The lowest value of the range.
 * @param max - The highest value of the range.
 * @returns The fraction of the track, 0 to 1.
 */
export function scaleFraction(value: number, min: number, max: number): number {
  return Math.min(Math.max((value - min) / (max - min), 0), 1);
}

/**
 * The black column of an alarm bar: from the bottom of the label key to the bottom of the card, as
 * wide as the card (B8-ALM-163).
 *
 * @param box - The box of the bar control.
 * @returns The box of the black column.
 */
export function barColumnOf(box: ScreenBox): ScreenBox {
  return {
    left: box.left,
    top: box.top + BAR_PARTS.labelHeight,
    width: box.width,
    height: box.height - BAR_PARTS.labelHeight,
  };
}

/**
 * The part of the black column between the two dividers, where the line of the value moves
 * (B8-ALM-163): y +69..+232 of a card of 262 px.
 *
 * @param box - The box of the bar control.
 * @returns The box between the dividers, as wide as the card.
 */
export function barTrackOf(box: ScreenBox): ScreenBox {
  const top = box.top + BAR_PARTS.labelHeight + BAR_PARTS.limitHeight + BAR_PARTS.dividerHeight;
  const bottom = box.top + box.height - BAR_PARTS.limitHeight - BAR_PARTS.dividerHeight;
  return { left: box.left, top, width: box.width, height: bottom - top };
}

/**
 * The area the centre of the line of a value moves in: the track less half the line at both ends, so
 * that the line stays between the dividers, and less the inset at both sides (B8-ALM-163).
 *
 * @param box - The box of the bar control.
 * @returns The box of the line.
 */
export function barLineTrackOf(box: ScreenBox): ScreenBox {
  const track = barTrackOf(box);
  return {
    left: track.left + BAR_PARTS.lineInset,
    top: track.top + BAR_PARTS.lineHeight / 2,
    width: track.width - 2 * BAR_PARTS.lineInset,
    height: track.height - BAR_PARTS.lineHeight,
  };
}

/**
 * The black bar of a column scale: as high as the scale, centred (B8-ALM-182).
 *
 * @param box - The box of the scale control.
 * @returns The box of the black bar.
 */
export function scaleTrackOf(box: ScreenBox): ScreenBox {
  return {
    left: box.left + (box.width - SCALE_PARTS.trackWidth) / 2,
    top: box.top,
    width: SCALE_PARTS.trackWidth,
    height: box.height,
  };
}

/**
 * The top row of the line that marks a value on a bar: the line is centred on the value.
 *
 * @param track - The black bar.
 * @param fraction - The position of the value on the scale, 0 at the bottom to 1 at the top.
 * @param lineHeight - The height of the line.
 * @returns The first row of the line, whole px.
 */
export function lineTopOf(track: ScreenBox, fraction: number, lineHeight: number): number {
  return Math.round(track.top + track.height * (1 - fraction) - lineHeight / 2);
}
