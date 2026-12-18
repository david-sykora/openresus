import { MODE_POSITIONS } from "./events.js";

import type { ModePosition } from "./events.js";

/** The angle of the knob pointer at each position, in degrees (0 = 12 o'clock, clockwise; D3-CTL-006, 01 "Mode knob"). */
export const KNOB_ANGLES: Readonly<Record<ModePosition, number>> = {
  manual: 270,
  monitor: 315,
  off: 0,
  pacer: 45,
  aed: 90,
};

/**
 * The position one detent from `position`, or `undefined` beyond the mechanical ends: a rotate
 * beyond `manual` (counter-clockwise) or beyond `aed` (clockwise) does nothing (D3-CTL-063).
 *
 * @param position - The current position.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns The neighbouring position, or `undefined` at an end.
 */
export function neighbourOf(position: ModePosition, delta: -1 | 1): ModePosition | undefined {
  return MODE_POSITIONS[MODE_POSITIONS.indexOf(position) + delta];
}
