import { buttonControl, menuOf, tabOf } from "./controls.js";

import type { MenuDefinition } from "./menu-definition.js";

/** The left column of the Monitor Setup menu, x 72 (B8-OPT-021, B8-OPT-023). */
const LEFT_X = 72;

/** The right column of the Main Setup tab, x 372 (B8-OPT-021). */
const RIGHT_X = 372;

/**
 * The Monitor Setup menu (B8-OPT-020 to B8-OPT-024, B8-OPT-030 to B8-OPT-042): the tabs
 * `Main Setup` and `Defaults & Service`. No leaf is in scope, so every enabled button shows the
 * Not Implemented notice and the menu changes no device state (B8-OPT-024, B8-OPT-064).
 */
export const MONITOR_SETUP_MENU: MenuDefinition = menuOf({
  id: "monitorSetup",
  titleKey: "device.monitorB8.menu.title.monitorSetup",
  tabs: [
    tabOf("mainSetup", "device.monitorB8.menu.tab.mainSetup", [
      buttonControl(
        "screenSetup",
        { x: LEFT_X, row: 0 },
        "device.monitorB8.menu.button.screenSetup",
      ),
      buttonControl("colors", { x: LEFT_X, row: 1 }, "device.monitorB8.menu.button.colors"),
      buttonControl(
        "soundVolumes",
        { x: LEFT_X, row: 2 },
        "device.monitorB8.menu.button.soundVolumes",
      ),
      buttonControl(
        "parameterSetup",
        { x: LEFT_X, row: 3 },
        "device.monitorB8.menu.button.parameterSetup",
      ),
      buttonControl(
        "touchscreenOff",
        { x: LEFT_X, row: 5 },
        "device.monitorB8.menu.button.touchscreenOff",
      ),
      buttonControl(
        "batteryStatus",
        { x: LEFT_X, row: 6 },
        "device.monitorB8.menu.button.batteryStatus",
      ),
      buttonControl(
        "admitDischarge",
        { x: RIGHT_X, row: 0 },
        "device.monitorB8.menu.button.admitDischarge",
        { icon: "person" },
      ),
      buttonControl("standby", { x: RIGHT_X, row: 1 }, "device.monitorB8.menu.button.standby"),
      buttonControl("printing", { x: RIGHT_X, row: 2 }, "device.monitorB8.menu.button.printing"),
    ]),
    tabOf("defaultsService", "device.monitorB8.menu.tab.defaultsService", [
      buttonControl(
        "defaultSetup",
        { x: LEFT_X, row: 0 },
        "device.monitorB8.menu.button.defaultSetup",
      ),
      buttonControl(
        "ipCalibration",
        { x: LEFT_X, row: 1 },
        "device.monitorB8.menu.button.ipCalibration",
      ),
      buttonControl(
        "serviceCalibrations",
        { x: LEFT_X, row: 2 },
        "device.monitorB8.menu.button.serviceCalibrations",
      ),
      buttonControl("service", { x: LEFT_X, row: 3 }, "device.monitorB8.menu.button.service"),
    ]),
  ],
});
