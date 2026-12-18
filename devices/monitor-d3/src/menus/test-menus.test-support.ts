import { monitorD3FactoryProfile } from "@openresus/protocol";

import { initialTraineeSettings } from "../machine/trainee-settings.js";
import { NO_THERAPY_FACTS } from "../therapy/therapy-facts.js";
import { noticeLeaf, runItem, submenuItem } from "./menu-items.js";
import { menuCatalogue } from "./menu-types.js";

import type { MonitorD3Event } from "../machine/events.js";
import type {
  DropDownItem,
  MenuCatalogue,
  MenuDefinition,
  MenuRun,
  MenuView,
  NumericItem,
} from "./menu-types.js";

/**
 * Test menus for the panel engine: every item kind, a disabled item, a notice mark, a drop-down at
 * the bottom edge and one with seven choices. The fields write the brightness (a number 1 to 10) of
 * the trainee settings, which is enough to see what applied.
 */

/** A view of the device for the menus. */
export function testView(mode: MenuView["mode"] = "monitor", brightness = 8): MenuView {
  return {
    mode,
    settings: { ...initialTraineeSettings(monitorD3FactoryProfile), brightness },
    profile: monitorD3FactoryProfile,
    dialog: undefined,
    nibpMeasuring: false,
    alarmsRunning: true,
    alarmsOff: false,
    therapy: NO_THERAPY_FACTS,
    pacer: undefined,
  };
}

/** The event that writes a number into the brightness of the settings: the probe of what a field applied. */
export function brightnessEvent(view: MenuView, value: string | number): MonitorD3Event {
  return {
    type: "trainee.settingsChanged",
    settings: { ...view.settings, brightness: Number(value) },
  };
}

/** The run of a button that stays and shows the notice, to see that a function ran. */
const STAY: MenuRun = { events: [{ type: "notice.show" }], then: "stay" };

/** A drop-down with the given number of choices 1..n, written to the brightness. */
export function dropDown(id: string, row: number, count: number, column: 0 | 1 = 1): DropDownItem {
  return {
    kind: "dropdown",
    id,
    column,
    row,
    label: "device.monitorD3.menu.others.brightness",
    choices: Array.from({ length: count }, (_unused, index) => ({
      value: index + 1,
      label: "device.monitorD3.menu.others.keyVolume" as const,
    })),
    current: (view) => view.settings.brightness,
    apply: brightnessEvent,
  };
}

/** A numeric field 0..5 written to the brightness; it applies at the press, or at each detent. */
export function numberField(id: string, row: number, live: boolean): NumericItem {
  return {
    kind: "numeric",
    id,
    column: 1,
    row,
    label: "device.monitorD3.menu.others.keyVolume",
    min: 0,
    max: 5,
    step: 1,
    current: (view) => view.settings.brightness,
    apply: brightnessEvent,
    ...(live ? { applyAtEachDetent: true } : {}),
  };
}

/** The root test menu: two columns of three rows, every kind of item and a footer with `Previous Menu`. */
export const ROOT_MENU: MenuDefinition = {
  id: "root",
  titleKey: "device.monitorD3.menu.main.title",
  footer: "previousExit",
  order: "rows",
  items: [
    runItem("run", 0, 0, "device.monitorD3.menu.main.review", () => STAY),
    submenuItem("sub", 1, 0, "device.monitorD3.menu.main.others", "child"),
    runItem("off", 0, 1, "device.monitorD3.menu.main.userTest", () => STAY),
    dropDown("list", 1, 3),
    noticeLeaf("marked", 0, 2, "device.monitorD3.menu.review.trends"),
    numberField("number", 2, false),
  ],
};

/** A root menu whose `off` item is disabled. */
export const DISABLED_MENU: MenuDefinition = {
  ...ROOT_MENU,
  id: "disabled",
  items: ROOT_MENU.items.map((item) =>
    item.id === "off" ? { ...item, disabled: () => true } : item,
  ),
};

/** The child menu of `root`. */
export const CHILD_MENU: MenuDefinition = {
  id: "child",
  titleKey: "device.monitorD3.menu.others.title",
  footer: "previousExit",
  order: "columns",
  items: [runItem("only", 0, 0, "device.monitorD3.menu.review.reviewEvents", () => STAY)],
};

/** A menu of five rows whose last row holds a drop-down: its list does not fit below and opens above. */
export const BOTTOM_MENU: MenuDefinition = {
  id: "bottom",
  titleKey: "device.monitorD3.menu.main.title",
  footer: "exit",
  order: "rows",
  items: [
    runItem("r0", 0, 0, "device.monitorD3.menu.main.review", () => STAY),
    runItem("r1", 0, 1, "device.monitorD3.menu.main.review", () => STAY),
    runItem("r2", 0, 2, "device.monitorD3.menu.main.review", () => STAY),
    runItem("r3", 0, 3, "device.monitorD3.menu.main.review", () => STAY),
    dropDown("last", 4, 3, 0),
    dropDown("first", 0, 3, 1),
  ],
};

/** A menu with a drop-down of seven choices, which scrolls (6 rows show). */
export const LONG_MENU: MenuDefinition = {
  id: "long",
  titleKey: "device.monitorD3.menu.main.title",
  footer: "exit",
  order: "rows",
  items: [dropDown("seven", 0, 7, 0), numberField("live", 1, true)],
};

/** The shell: no items, `Exit` alone. */
export const EMPTY_MENU: MenuDefinition = {
  id: "empty",
  titleKey: "device.monitorD3.menu.main.title",
  footer: "exit",
  order: "rows",
  items: [],
};

/** The catalogue of the test menus. */
export const TEST_MENUS: MenuCatalogue = menuCatalogue([
  ROOT_MENU,
  DISABLED_MENU,
  CHILD_MENU,
  BOTTOM_MENU,
  LONG_MENU,
  EMPTY_MENU,
]);
