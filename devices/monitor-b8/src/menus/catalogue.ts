import { ALARMS_SETUP_MENU } from "./alarms-setup-menu.js";
import { CO2_MENU } from "./co2-menu.js";
import { ECG_MENU } from "./ecg-menu.js";
import { MONITOR_SETUP_MENU } from "./monitor-setup.js";
import { NIBP_MENU } from "./nibp-menu.js";
import { PROCEDURES_MENU } from "./procedures.js";
import { SPO2_MENU } from "./spo2-menu.js";
import { TEMPERATURE_MENU } from "./temperature-menu.js";

import type { MenuDefinition, MenuLookup } from "./menu-definition.js";

/** Every menu of the device. */
export const MENUS: readonly MenuDefinition[] = [
  ALARMS_SETUP_MENU,
  MONITOR_SETUP_MENU,
  PROCEDURES_MENU,
  ECG_MENU,
  SPO2_MENU,
  NIBP_MENU,
  CO2_MENU,
  TEMPERATURE_MENU,
];

/**
 * The menus of the device by id (`alarmsSetup`, `monitorSetup`, `procedures`, `ecg`, `spo2`,
 * `nibp`, `co2`, `temperature`).
 *
 * @param id - The id of a menu.
 * @returns The menu, or `undefined` for an unknown id.
 */
export const monitorB8Menus: MenuLookup = (id) => MENUS.find((menu) => menu.id === id);

/** The menu a touch on a parameter window opens (B8-SCR-044, B8-ECG-050, B8-SPO-020, B8-NBP-070, B8-CO2-014, B8-TMP-006). */
export const WINDOW_MENUS = {
  hr: "ecg",
  spo2: "spo2",
  co2: "co2",
  temp: "temperature",
  nibp: "nibp",
} as const;

/** The tab of the `Alarms Setup` menu that the icon slot opens (B8-SCR-020, B8-ALM-087). */
export const ICON_SLOT_TAB = "audibleVisual";
