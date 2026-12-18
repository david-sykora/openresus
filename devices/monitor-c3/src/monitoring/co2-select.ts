import { CO2_SPEEDS, CO2_UNITS, SCALE_INDEXES } from "./co2.js";
import { ROW_IDS } from "./context-menus.js";

import type { FieldId } from "../menus/field-order.js";
import type { MonitoringState } from "./channel-state.js";

/** A value confirmed in a row of a CO2 context menu (MO12). */
export interface Co2Selection {
  readonly field: FieldId;
  readonly rowId: string;
  readonly valueIndex: number;
}

/**
 * Applies a confirmed row of a CO2 context menu at once: a unit change converts the field, the
 * limits, the curve label and the scale and keeps the position of the scale in its list; the scale
 * and the sweep speed apply to the capnogram (C3-CO2-007, C3-CO2-008, CO07, CO08).
 *
 * @param state - The monitoring state.
 * @param selection - The field, the row and the index of the value.
 * @returns The new state; unchanged for a row or an index that does not exist.
 */
export function applyCo2Selection(
  state: MonitoringState,
  selection: Co2Selection,
): MonitoringState {
  const { display } = state;
  const { rowId, valueIndex } = selection;
  const unit = rowId === ROW_IDS.unit ? CO2_UNITS.at(valueIndex) : undefined;
  const scale = rowId === ROW_IDS.scale ? SCALE_INDEXES.at(valueIndex) : undefined;
  const speed = rowId === ROW_IDS.sweep ? CO2_SPEEDS.at(valueIndex) : undefined;
  return {
    ...state,
    display: {
      ...display,
      co2Unit: unit ?? display.co2Unit,
      co2Scale: scale ?? display.co2Scale,
      co2Speed: speed ?? display.co2Speed,
    },
  };
}
