import { textWidthPx } from "./text-metrics.js";
import {
  BELL_GAP_PX,
  BELL_SIZE_PX,
  GLYPH_SPACE_AFTER_PX,
  GLYPH_SPACE_BEFORE_PX,
  GLYPH_WIDTH_PX,
  LIMITS_RIGHT_INSET_PX,
  PREFIX_GAP_PX,
} from "./window-layout.js";

import type { LimitDisplay } from "./value-format.js";
import type { WindowLimits } from "./windows.js";

/** The positions of the parts of the limits in a window, in px from its left edge (B8-SCR-039 to B8-SCR-041). */
export interface LimitsLayout {
  /** The right edge of the high limit. */
  readonly highRight: number;
  /** The left edge of the limit separator glyph. */
  readonly glyphLeft: number;
  /** The right edge of the low limit. */
  readonly lowRight: number;
  /** The right edge of the prefix before the low limit; `undefined` without a prefix. */
  readonly prefixRight: number | undefined;
  /** The left edge of the alarm-off symbol, 6 px left of the limits. */
  readonly bellLeft: number;
}

/** The text of a limit: its number, or the word `OFF` (B8-SCR-039). */
export function limitText(limit: LimitDisplay, offText: string): string {
  return limit.kind === "off" ? offText : limit.text;
}

/** The right edge of the limits and of a window message: 8 px left of the window width (B8-SCR-039, B8-SCR-043). */
export function limitsRight(windowWidth: number): number {
  return windowWidth - LIMITS_RIGHT_INSET_PX;
}

/**
 * Lays the limits out from the right: the high limit ends 8 px left of the window width, the
 * separator glyph (8 px wide, 5 px of space before the high limit and 1 px after the low limit)
 * left of it, the low limit left of the glyph, a sub-value prefix before it, and the alarm-off
 * symbol 6 px left of all of them (B8-SCR-039, B8-SCR-040, B8-SCR-041).
 *
 * @param limits - The limits of the window.
 * @param offText - The text of a limit that is off (`OFF`).
 * @param windowWidth - The width of the window.
 * @returns The positions.
 */
export function limitsLayoutOf(
  limits: WindowLimits,
  offText: string,
  windowWidth: number,
): LimitsLayout {
  const highRight = limitsRight(windowWidth);
  const highLeft = highRight - textWidthPx(limitText(limits.high, offText), "winLabel");
  const glyphLeft = Math.round(highLeft - GLYPH_SPACE_AFTER_PX - GLYPH_WIDTH_PX);
  const lowRight = glyphLeft - GLYPH_SPACE_BEFORE_PX;
  const lowLeft = lowRight - textWidthPx(limitText(limits.low, offText), "winLabel");
  const prefixRight = limits.prefix === undefined ? undefined : lowLeft - PREFIX_GAP_PX;
  const prefixLeft =
    limits.prefix === undefined || prefixRight === undefined
      ? lowLeft
      : prefixRight - textWidthPx(limits.prefix, "winLabel");
  return {
    highRight,
    glyphLeft,
    lowRight,
    prefixRight,
    bellLeft: prefixLeft - BELL_GAP_PX - BELL_SIZE_PX,
  };
}

/** The positions of a window message that stands in place of the limits (B8-SCR-043). */
export interface MessageLayout {
  /** The right edge of the text: where the limits end. */
  readonly right: number;
  /** The left edge of the alarm-off symbol, 6 px left of the text. */
  readonly bellLeft: number;
}

/**
 * Lays a window message out: right-aligned at the place of the limits (B8-SCR-043); the alarm-off
 * symbol, if the alarm is off, stands 6 px left of it like of the limits.
 *
 * @param text - The message.
 * @param windowWidth - The width of the window.
 * @returns The positions.
 */
export function messageLayoutOf(text: string, windowWidth: number): MessageLayout {
  const right = limitsRight(windowWidth);
  return { right, bellLeft: right - textWidthPx(text, "winLabel") - BELL_GAP_PX - BELL_SIZE_PX };
}
