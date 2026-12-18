import type { MenuDefinition } from "@openresus/device-sdk";

import type { CprSelection, CprSetting } from "../metronome/index.js";

/** One row of the `CPR Metronome` menu. */
interface CprMenuRow {
  readonly id: CprSelection;
  readonly labelKey: string;
}

/**
 * The rows of the `CPR Metronome` menu (SC-073, L15-CPR-004) in the order the speed dial moves
 * through them: the left column top to bottom (`Adult - No Airway`, `Adult - Airway`,
 * `Stop Metronome`), then the right column (`Youth - No Airway`, `Youth - Airway`) (L15-CPR-011).
 * Every row is an action that closes the menu.
 */
const CPR_MENU_ROWS = [
  { id: "adultNoAirway", labelKey: "device.monitorL15.msg.cprAdultNoAirway" },
  { id: "adultAirway", labelKey: "device.monitorL15.msg.cprAdultAirway" },
  { id: "stop", labelKey: "device.monitorL15.msg.cprStopMetronome" },
  { id: "youthNoAirway", labelKey: "device.monitorL15.msg.cprYouthNoAirway" },
  { id: "youthAirway", labelKey: "device.monitorL15.msg.cprYouthAirway" },
] as const satisfies readonly CprMenuRow[];

/**
 * The `CPR Metronome` menu with the active setting highlighted (L15-CPR-004, L15-CPR-011).
 *
 * @param active - The setting the metronome runs with.
 * @returns The menu definition; the highlight starts on the row of the setting.
 */
export function cprMenu(active: CprSetting): MenuDefinition {
  return {
    id: "cpr",
    titleKey: "device.monitorL15.msg.cprMetronomeTitle",
    items: CPR_MENU_ROWS.map((row) => ({
      id: row.id,
      kind: "action",
      labelKey: row.labelKey,
      closeOnSelect: true,
    })),
    initialIndex: CPR_MENU_ROWS.findIndex((row) => row.id === active),
  };
}

/**
 * What a press of the speed dial selects in the `CPR Metronome` menu (UI16, UI17).
 *
 * @param rowId - The ID of the highlighted row.
 * @returns The setting or `stop`; `undefined` for an ID that is no row of the menu.
 */
export function cprSelectionOf(rowId: string): CprSelection | undefined {
  return CPR_MENU_ROWS.find((row) => row.id === rowId)?.id;
}
