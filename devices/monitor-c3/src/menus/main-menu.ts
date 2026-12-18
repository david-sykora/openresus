import type { ListMenuItem } from "./area-hooks.js";

/** The ids of the main-menu items, top to bottom (C3-OPT-027). */
type MainItemId =
  | "alarms"
  | "signals"
  | "printer"
  | "telemetry"
  | "shortRange"
  | "ecg"
  | "oximetry"
  | "co2"
  | "nibp"
  | "ibp"
  | "defib"
  | "patient"
  | "system";

/** The ids of the submenu entries; the same text has the same id in every submenu (C3-OPT-031). */
type EntryId =
  | "settings"
  | "limits"
  | "autolimits"
  | "curves"
  | "parameters"
  | "views"
  | "editViews"
  | "record"
  | "trend"
  | "trendPage"
  | "ecg12"
  | "cprSummary"
  | "textMessage"
  | "connect"
  | "abortFax"
  | "services"
  | "networks"
  | "connections"
  | "missionUpload"
  | "offlineMode"
  | "discovery"
  | "disconnect"
  | "calibrP1"
  | "calibrP2"
  | "calibrP3"
  | "calibrP4"
  | "cpr"
  | "cprTest"
  | "editData"
  | "eraseData"
  | "login"
  | "info"
  | "events"
  | "demo"
  | "startPairing";

function item(id: MainItemId): ListMenuItem {
  return { id, textKey: `device.monitorC3.menu.main.${id}` };
}

function entry(id: EntryId): ListMenuItem {
  return { id, textKey: `device.monitorC3.menu.entry.${id}` };
}

/** One item of the main menu with the entries of its submenu. */
interface MainMenuBranch {
  readonly item: ListMenuItem;
  readonly entries: readonly ListMenuItem[];
}

/**
 * The main menu tree (11, "Main menu tree"; C3-OPT-027, C3-OPT-031): the 13 items in the order of
 * C3-OPT-027 and their submenu entries in the order of the table. Entries for the user
 * OPERATOR are shown like all others (OQ-771); `Telemetry` shows `Connect`,
 * never `Disconnect` (OQ-772).
 */
const TREE: readonly MainMenuBranch[] = [
  { item: item("alarms"), entries: [entry("settings"), entry("limits"), entry("autolimits")] },
  {
    item: item("signals"),
    entries: [
      entry("curves"),
      entry("parameters"),
      entry("views"),
      entry("editViews"),
      entry("record"),
    ],
  },
  {
    item: item("printer"),
    entries: [
      entry("curves"),
      entry("trend"),
      entry("trendPage"),
      entry("ecg12"),
      entry("settings"),
      entry("cprSummary"),
      entry("textMessage"),
    ],
  },
  {
    item: item("telemetry"),
    entries: [
      entry("connect"),
      entry("abortFax"),
      entry("settings"),
      entry("services"),
      entry("networks"),
      entry("connections"),
      entry("missionUpload"),
      entry("offlineMode"),
    ],
  },
  {
    item: item("shortRange"),
    entries: [
      entry("discovery"),
      entry("settings"),
      entry("connections"),
      entry("connect"),
      entry("disconnect"),
    ],
  },
  { item: item("ecg"), entries: [entry("settings")] },
  { item: item("oximetry"), entries: [entry("settings")] },
  { item: item("co2"), entries: [entry("settings")] },
  { item: item("nibp"), entries: [entry("settings")] },
  {
    item: item("ibp"),
    entries: [
      entry("settings"),
      entry("calibrP1"),
      entry("calibrP2"),
      entry("calibrP3"),
      entry("calibrP4"),
    ],
  },
  { item: item("defib"), entries: [entry("settings"), entry("cpr"), entry("cprTest")] },
  {
    item: item("patient"),
    entries: [entry("editData"), entry("eraseData"), entry("settings")],
  },
  {
    item: item("system"),
    entries: [
      entry("settings"),
      entry("login"),
      entry("info"),
      entry("events"),
      entry("demo"),
      entry("startPairing"),
    ],
  },
];

/** The 13 items of the main menu from top to bottom (C3-OPT-027). */
export const MAIN_MENU_ITEMS: readonly ListMenuItem[] = TREE.map((branch) => branch.item);

/**
 * The entries of the submenu of a main-menu item, in the order of the main menu tree.
 *
 * @param itemId - The id of the item, for example `signals`.
 * @returns The entries from top to bottom; empty for an id that is not an item of the main menu.
 */
export function mainMenuEntries(itemId: string): readonly ListMenuItem[] {
  return TREE.find((branch) => branch.item.id === itemId)?.entries ?? [];
}
