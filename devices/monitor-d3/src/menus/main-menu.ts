import { closingRun, liveNumberItem, noticeLeaf, runItem, submenuItem } from "./menu-items.js";

import type { MonitorD3Event } from "../machine/events.js";
import type { MenuDefinition, MenuView } from "./menu-types.js";

/**
 * The tree of the main menu of 11 as menu definitions (D3-SCR-077, D3-OPT-030 to D3-OPT-058): the
 * in-scope panels `Main Menu`, `Review` and `Others` with their leaves, each leaf that is not in
 * scope showing the notice.
 */

/** The ids of the panels of the tree. */
export const MAIN_MENU = "main";
export const REVIEW_MENU = "review";
export const OTHERS_MENU = "others";
export const ALARM_SETUP_MENU = "alarmSetup";

/** The trainee settings changed by one field (D3-PWR-091): the whole object is replaced. */
function settingsEvent(view: MenuView, change: Partial<MenuView["settings"]>): MonitorD3Event {
  return { type: "trainee.settingsChanged", settings: { ...view.settings, ...change } };
}

/** `High Contrast` reads `Full Color` while the high-contrast palette is on (D3-SCR-078). */
function paletteLabel(
  view: MenuView,
): "device.monitorD3.menu.main.highContrast" | "device.monitorD3.menu.main.fullColor" {
  return view.settings.highContrast
    ? "device.monitorD3.menu.main.fullColor"
    : "device.monitorD3.menu.main.highContrast";
}

/** `Main Menu` (D3-OPT-031): three rows of two columns, the knob row by row. */
export const MAIN_MENU_DEFINITION: MenuDefinition = {
  id: MAIN_MENU,
  titleKey: "device.monitorD3.menu.main.title",
  footer: "exit",
  order: "rows",
  items: [
    submenuItem("alarmSetup", 0, 0, "device.monitorD3.menu.main.alarmSetup", ALARM_SETUP_MENU),
    noticeLeaf("patientDemographics", 0, 1, "device.monitorD3.menu.main.patientDemographics"),
    submenuItem("review", 0, 2, "device.monitorD3.menu.main.review", REVIEW_MENU),
    noticeLeaf("userTest", 1, 0, "device.monitorD3.menu.main.userTest"),
    submenuItem("others", 1, 1, "device.monitorD3.menu.main.others", OTHERS_MENU),
    runItem("palette", 1, 2, paletteLabel, (view) =>
      closingRun(settingsEvent(view, { highContrast: !view.settings.highContrast })),
    ),
  ],
};

/** `Review` (D3-OPT-036): one column of three leaves that show the notice. */
export const REVIEW_MENU_DEFINITION: MenuDefinition = {
  id: REVIEW_MENU,
  titleKey: "device.monitorD3.menu.review.title",
  footer: "previousExit",
  order: "columns",
  items: [
    noticeLeaf("reviewEvents", 0, 0, "device.monitorD3.menu.review.reviewEvents"),
    noticeLeaf("trends", 0, 1, "device.monitorD3.menu.review.trends"),
    noticeLeaf("cprEventReview", 0, 2, "device.monitorD3.menu.review.cprEventReview"),
  ],
};

/** `Others` (D3-OPT-037): the left column down, then the right column, then the footer. */
export const OTHERS_MENU_DEFINITION: MenuDefinition = {
  id: OTHERS_MENU,
  titleKey: "device.monitorD3.menu.others.title",
  footer: "previousExit",
  order: "columns",
  items: [
    noticeLeaf("configuration", 0, 0, "device.monitorD3.menu.others.configuration"),
    noticeLeaf("archives", 0, 1, "device.monitorD3.menu.others.archives"),
    noticeLeaf("recordSetup", 0, 2, "device.monitorD3.menu.others.recordSetup"),
    noticeLeaf("maintenance", 0, 3, "device.monitorD3.menu.others.maintenance"),
    noticeLeaf("waves", 0, 4, "device.monitorD3.menu.others.waves"),
    noticeLeaf("networkConnection", 1, 0, "device.monitorD3.menu.others.networkConnection"),
    noticeLeaf("eventSummary", 1, 1, "device.monitorD3.menu.others.eventSummary"),
    liveNumberItem(
      "brightness",
      2,
      "device.monitorD3.menu.others.brightness",
      { min: 1, max: 10, step: 1 },
      {
        current: (view) => view.settings.brightness,
        apply: (view, value) => settingsEvent(view, { brightness: value }),
      },
    ),
    liveNumberItem(
      "keyVolume",
      3,
      "device.monitorD3.menu.others.keyVolume",
      { min: 0, max: 10, step: 1 },
      {
        current: (view) => view.settings.keyVolume,
        apply: (view, value) => settingsEvent(view, { keyVolume: value }),
      },
    ),
  ],
};
