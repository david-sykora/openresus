import { ROW_IDS } from "./context-menus.js";
import { CURVE_SPEEDS } from "./ecg-display.js";

import type { MonitoringState } from "./channel-state.js";

/**
 * Applies the confirmed sweep row of the pleth curve context menu at once (C3-SPO-013, SP13, OQ-607).
 *
 * @param state - The monitoring state.
 * @param rowId - The confirmed row.
 * @param valueIndex - The index of the confirmed value.
 * @returns The new state; unchanged for a row or an index that does not exist.
 */
export function applyPlethSelection(
  state: MonitoringState,
  rowId: string,
  valueIndex: number,
): MonitoringState {
  const speed = rowId === ROW_IDS.sweep ? CURVE_SPEEDS.at(valueIndex) : undefined;
  return speed === undefined
    ? state
    : { ...state, display: { ...state.display, plethSpeed: speed } };
}
