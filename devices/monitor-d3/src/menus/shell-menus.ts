import type { MenuDefinition } from "./menu-types.js";

/**
 * The ids of the menus of the parameter blocks, and the menus that are shells only: the title, an
 * empty body and `Exit` alone with the focus on it.
 */

/** The panels of the parameter blocks, opened by a press on the focused block (MN06, D3-SCR-065). */
export const ECG_SETUP_MENU = "ecgSetup";
export const SPO2_SETUP_MENU = "spo2Setup";
export const PR_SETUP_MENU = "prSetup";
export const CO2_SETUP_MENU = "co2Setup";
export const NIBP_SETUP_MENU = "nibpSetup";

/** The shell definitions: none, every menu has its items. */
export const SHELL_DEFINITIONS: readonly MenuDefinition[] = [];
