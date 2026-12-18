import type { DashPattern } from "./sweep-types.js";

/**
 * Dash pattern of the baseline of a disconnected channel: 13 px dash, 13 px gap
 * (L15-SCR-090). The pattern is a setting of the sweep, not fixed in the
 * renderer; use this value or your own.
 */
export const disconnectedDash: DashPattern = { dashPx: 13, gapPx: 13 };

/**
 * Dash pattern of the zero line of an active CO2 channel: 3 px dash, 2 px gap
 * (L15-SCR-090).
 */
export const zeroLineDash: DashPattern = { dashPx: 3, gapPx: 2 };
