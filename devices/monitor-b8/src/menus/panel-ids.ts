import type { TabLevel } from "./panel-events.js";

/** The id of the `Alarms Setup` menu (B8-ALM-160). */
export const ALARMS_SETUP_ID = "alarmsSetup";

/** The focus id of the exit key `Close` / `Previous Menu` (B8-SCR-076). */
export const EXIT_FOCUS_ID = "panel.exit";

/**
 * The focus id of a tab.
 *
 * @param level - The row of the tab.
 * @param id - The id of the tab.
 * @returns `panel.submenu.<id>` or `panel.tab.<id>`.
 */
export function tabFocusId(level: TabLevel, id: string): string {
  return `panel.${level}.${id}`;
}

/**
 * The focus id of a content control.
 *
 * @param id - The id of the control.
 * @returns `panel.control.<id>`.
 */
export function controlFocusId(id: string): string {
  return `panel.control.${id}`;
}

/**
 * The focus id of a menu-bar key.
 *
 * @param key - The key, for example `home` or `procedures`.
 * @returns `key.<key>`.
 */
export function keyFocusId(key: string): string {
  return `key.${key}`;
}
