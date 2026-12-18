import { lookupEntry, tableOf } from "../machine/lookup.js";

/**
 * The menus of MonitorL15 (13-statechart, "Menu table"): their IDs, the screens
 * of the screen catalogue that show them and how their timeout is chosen.
 */

/** Timeout in milliseconds of the menus that do not follow the setup profile: 30 s (L15-SCR-052). */
export const FIXED_MENU_TIMEOUT_MS = 30_000;

/** The ID of every menu of the menu table. */
export const MENU_IDS = [
  "lead",
  "size",
  "hr",
  "cpr",
  "spo2",
  "nibp",
  "ip",
  "temp",
  "co2",
  "channel",
  "options",
  "optionsPatient",
  "optionsPacing",
  "optionsDateTime",
  "optionsVolume",
  "optionsArchives",
  "optionsPrint",
  "events",
  "transmit",
  "wireless",
  "twelveLeadAge",
  "twelveLeadSex",
  "notImplemented",
] as const;

/** The ID of a menu. */
export type MenuId = (typeof MENU_IDS)[number];

/** The ID of a screen of the catalogue that shows a menu. */
export type MenuScreenId =
  | "SC-070"
  | "SC-071"
  | "SC-072"
  | "SC-073"
  | "SC-074"
  | "SC-075"
  | "SC-076"
  | "SC-077"
  | "SC-078"
  | "SC-079"
  | "SC-082"
  | "SC-083"
  | "SC-084"
  | "SC-085"
  | "SC-086"
  | "SC-087"
  | "SC-088"
  | "SC-140"
  | "SC-150"
  | "SC-151"
  | "SC-160"
  | "SC-170"
  | "SC-174";

/** Which timeout a menu uses: the one of the setup profile or the fixed 30 s. */
export type MenuTimeoutKind = "setup" | "fixed";

/** What the menu table says about one menu. */
export interface MenuSpec {
  /** The screen of the catalogue that shows the menu. */
  readonly screen: MenuScreenId;
  /** `fixed` for the pacing, 12-lead age and sex and transmit menus (L15-SCR-052). */
  readonly timeout: MenuTimeoutKind;
}

/** The menu table by menu ID. */
const MENU_CATALOGUE: Readonly<Record<MenuId, MenuSpec>> = {
  lead: { screen: "SC-070", timeout: "setup" },
  size: { screen: "SC-071", timeout: "setup" },
  hr: { screen: "SC-072", timeout: "setup" },
  cpr: { screen: "SC-073", timeout: "setup" },
  spo2: { screen: "SC-074", timeout: "setup" },
  nibp: { screen: "SC-075", timeout: "setup" },
  ip: { screen: "SC-076", timeout: "setup" },
  temp: { screen: "SC-077", timeout: "setup" },
  co2: { screen: "SC-078", timeout: "setup" },
  channel: { screen: "SC-079", timeout: "setup" },
  options: { screen: "SC-082", timeout: "setup" },
  optionsPatient: { screen: "SC-083", timeout: "setup" },
  optionsPacing: { screen: "SC-084", timeout: "fixed" },
  optionsDateTime: { screen: "SC-085", timeout: "setup" },
  optionsVolume: { screen: "SC-086", timeout: "setup" },
  optionsArchives: { screen: "SC-087", timeout: "setup" },
  optionsPrint: { screen: "SC-088", timeout: "setup" },
  events: { screen: "SC-140", timeout: "setup" },
  transmit: { screen: "SC-160", timeout: "fixed" },
  wireless: { screen: "SC-170", timeout: "setup" },
  twelveLeadAge: { screen: "SC-150", timeout: "fixed" },
  twelveLeadSex: { screen: "SC-151", timeout: "fixed" },
  notImplemented: { screen: "SC-174", timeout: "setup" },
};

const MENU_TABLE = tableOf<MenuSpec>(MENU_CATALOGUE);

/**
 * What the menu table says about a menu.
 *
 * @param id - The menu.
 * @returns The screen and the timeout kind of the menu.
 */
export function menuSpec(id: MenuId): MenuSpec {
  return lookupEntry(MENU_TABLE, id);
}

/**
 * The timeout of a menu in milliseconds.
 *
 * @param id - The menu.
 * @param setupTimeoutS - The menu timeout of the setup profile in seconds (5, 10 or 30).
 * @returns 30 s for a menu with a fixed timeout, else the setup value.
 */
export function menuTimeoutMs(id: MenuId, setupTimeoutS: number): number {
  return menuSpec(id).timeout === "fixed" ? FIXED_MENU_TIMEOUT_MS : setupTimeoutS * 1000;
}
