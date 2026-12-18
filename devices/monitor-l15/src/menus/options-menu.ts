import type { MenuDefinition } from "@openresus/device-sdk";

import type { MenuId } from "./menu-catalogue.js";

/**
 * The `Options` menu (SC-082, L15-CTL-032): two columns of commands. The rows
 * are listed in the order the speed dial moves through them, the left column
 * top to bottom and then the right column (OQ-167); the menu opens on
 * `Patient...` and the highlight stops at the ends. `User Test` closes the menu
 * and does nothing else (L15-PWR-041, OQ-122).
 */
export const OPTIONS_MENU: MenuDefinition = {
  id: "options",
  titleKey: "device.monitorL15.menu.options.title",
  items: [
    { id: "patient", kind: "action", labelKey: "device.monitorL15.menu.options.item.patient" },
    { id: "pacing", kind: "action", labelKey: "device.monitorL15.menu.options.item.pacing" },
    { id: "dateTime", kind: "action", labelKey: "device.monitorL15.menu.options.item.dateTime" },
    {
      id: "alarmVolume",
      kind: "action",
      labelKey: "device.monitorL15.menu.options.item.alarmVolume",
    },
    { id: "archives", kind: "action", labelKey: "device.monitorL15.menu.options.item.archives" },
    { id: "print", kind: "action", labelKey: "device.monitorL15.menu.options.item.print" },
    {
      id: "userTest",
      kind: "action",
      labelKey: "device.monitorL15.menu.options.item.userTest",
      closeOnSelect: true,
    },
  ],
  initialIndex: 0,
};

/**
 * The menu each row of the `Options` menu opens (UI27 to UI32); `userTest` opens none. The
 * submenus are in the backlog, so every row opens the `Not Implemented` panel
 * (L15-OPT-008).
 */
export const OPTIONS_ROW_TARGETS: ReadonlyMap<string, MenuId> = new Map<string, MenuId>([
  ["patient", "notImplemented"],
  ["pacing", "notImplemented"],
  ["dateTime", "notImplemented"],
  ["alarmVolume", "notImplemented"],
  ["archives", "notImplemented"],
  ["print", "notImplemented"],
]);
