import { entryOf } from "../lookup.js";
import {
  NO_VALUE_BAR_COUNT,
  NO_VALUE_BAR_GAP_RATIO,
  NO_VALUE_BAR_HEIGHT_RATIO,
  NO_VALUE_BAR_WIDTH_RATIO,
  NO_VALUE_CENTRE_DROP_PX,
} from "./block-layout.js";
import { TYPE_CLASSES } from "./typography.js";

import type { TypeClass } from "./typography.js";

/** The geometry of one no-value bar of a value class (D3-SCR-042): 0.41 h wide, 0.14 h high, h the digit height. */
export interface NoValueBar {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The width of the three bars with their two gaps, in units of h: 3 x 0.41 + 2 x 0.06. */
const NO_VALUE_TOTAL_RATIO =
  NO_VALUE_BAR_COUNT * NO_VALUE_BAR_WIDTH_RATIO + (NO_VALUE_BAR_COUNT - 1) * NO_VALUE_BAR_GAP_RATIO;

/**
 * The three bars of the no-value look (D3-SCR-042): each 0.41 h wide and 0.14 h high with 0.06 h
 * gaps, from `left`, centred 3 px below the value's vertical centre. Where the three bars of the
 * class would pass `right` the bars keep their proportions and shrink until the last one ends at
 * `right` (guard of OQ-2412; with these ratios three bars fit in every block of the layouts).
 *
 * @param left - The left edge of the bars (block left + 40).
 * @param centre - The vertical centre of the value.
 * @param typeClass - The class of the value; its digit height is `h`.
 * @param right - The last x the bars may cover.
 * @returns The three bars, left to right.
 */
export function noValueBarsOf(
  left: number,
  centre: number,
  typeClass: TypeClass,
  right: number,
): readonly NoValueBar[] {
  const full = entryOf(TYPE_CLASSES, typeClass).heightPx;
  const h = Math.min(full, (right - left + 1) / NO_VALUE_TOTAL_RATIO);
  const width = NO_VALUE_BAR_WIDTH_RATIO * h;
  const height = NO_VALUE_BAR_HEIGHT_RATIO * h;
  const pitch = width + NO_VALUE_BAR_GAP_RATIO * h;
  return Array.from({ length: NO_VALUE_BAR_COUNT }, (_unused, index) => ({
    x: left + index * pitch,
    y: centre + NO_VALUE_CENTRE_DROP_PX - height / 2,
    width,
    height,
  }));
}
