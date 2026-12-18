import { describe, expect, it } from "vitest";

import { catalogueText } from "../catalogue.test-support.js";
import { entryOf } from "../lookup.js";
import {
  KEYS,
  PLACES,
  focusOf,
  messageKeys,
  startOn,
  touch,
} from "../machine/panel.test-support.js";
import { ICON_SLOT_TAB, MENUS, WINDOW_MENUS, monitorB8Menus } from "./catalogue.js";
import { NO_VALUES } from "./menu-definition.js";
import { pageOf } from "./menu-pages.js";
import { panelStep } from "./panel-reducer.js";

import type { MenuDefinition } from "./menu-definition.js";

/** The texts of the tabs of a row, in English. */
function labels(
  menu: MenuDefinition,
  level: "submenus" | "tabs",
  submenu?: string,
): readonly string[] {
  const page = pageOf(menu, { submenu, tab: undefined });
  const tabs = level === "submenus" ? page.submenus : page.tabs;
  return tabs.map((tab) => (catalogueText("en", tab.labelKey) ?? "").replace("\n", " "));
}

describe("MonitorB8 menu shells", () => {
  it("B8-ALM-160 B8-ALM-161 B8-SCR-050 Alarms Setup has the title Alarms Setup and the tabs Alarm Limits, Alarm Priorities, Arrhythmia, Audible & Visual, Pause Monitoring, left to right; Arrhythmia and Pause Monitoring show the notice and have no page", () => {
    const menu = monitorB8Menus("alarmsSetup");
    expect(catalogueText("en", menu?.titleKey ?? "device.monitorB8.name")).toBe("Alarms Setup");
    expect(menu !== undefined && labels(menu, "tabs")).toEqual([
      "Alarm Limits",
      "Alarm Priorities",
      "Arrhythmia",
      "Audible & Visual",
      "Pause Monitoring",
    ]);
    expect(menu?.tabs.map((tab) => [tab.id, tab.notice, tab.controls.length > 0])).toEqual([
      ["alarmLimits", false, true],
      ["alarmPriorities", false, true],
      ["arrhythmia", true, false],
      ["audibleVisual", false, true],
      ["pauseMonitoring", true, false],
    ]);
    expect(menu?.submenus).toEqual([]);
  });

  it("B8-ECG-050 the ECG menu has the submenu tabs ECG, ST, QT, Arrhythmia and, under ECG, the tabs Setup, Advanced, HR/PR Alarms, PVC/SVC Alarms", () => {
    const menu = monitorB8Menus("ecg");
    expect(catalogueText("en", menu?.titleKey ?? "device.monitorB8.name")).toBe("ECG");
    expect(menu !== undefined && labels(menu, "submenus")).toEqual([
      "ECG",
      "ST",
      "QT",
      "Arrhythmia",
    ]);
    expect(menu !== undefined && labels(menu, "tabs", "ecg")).toEqual([
      "Setup",
      "Advanced",
      "HR/PR Alarms",
      "PVC/SVC Alarms",
    ]);
  });

  it("B8-SPO-020 the SpO2 menu has the submenu tabs SpO2 and SpO2(2) and the tabs Setup and Alarms", () => {
    const menu = monitorB8Menus("spo2");
    expect(catalogueText("en", menu?.titleKey ?? "device.monitorB8.name")).toBe("SpO2");
    expect(menu !== undefined && labels(menu, "submenus")).toEqual(["SpO2", "SpO2(2)"]);
    expect(menu !== undefined && labels(menu, "tabs", "spo2")).toEqual(["Setup", "Alarms"]);
  });

  it("B8-NBP-070 the NIBP menu has the title Non-Invasive Blood Pressure, no submenu tabs and the tabs Setup and Alarms", () => {
    const menu = monitorB8Menus("nibp");
    expect(catalogueText("en", menu?.titleKey ?? "device.monitorB8.name")).toBe(
      "Non-Invasive Blood Pressure",
    );
    expect(menu?.submenus).toEqual([]);
    expect(menu !== undefined && labels(menu, "tabs")).toEqual(["Setup", "Alarms"]);
  });

  it("B8-CO2-014 the CO2 window opens the menu Airway Gas with the one submenu tab CO2 and the tabs Setup and Alarms", () => {
    const menu = monitorB8Menus("co2");
    expect(catalogueText("en", menu?.titleKey ?? "device.monitorB8.name")).toBe("Airway Gas");
    expect(menu !== undefined && labels(menu, "submenus")).toEqual(["CO2"]);
    expect(menu !== undefined && labels(menu, "tabs", "co2")).toEqual(["Setup", "Alarms"]);
  });

  it("B8-TMP-006 the temperature menu has the submenu tabs T1 and T2 and the tabs Setup and Alarms", () => {
    const menu = monitorB8Menus("temperature");
    expect(catalogueText("en", menu?.titleKey ?? "device.monitorB8.name")).toBe("Temperature");
    expect(menu !== undefined && labels(menu, "submenus")).toEqual(["T1", "T2"]);
    expect(menu !== undefined && labels(menu, "tabs", "t1")).toEqual(["Setup", "Alarms"]);
  });

  it("B8-OPT-060 B8-ALM-161 B8-ECG-056 B8-SPO-028 B8-TMP-006 the tabs marked notice are the ones the chapters name: Arrhythmia and Pause Monitoring of Alarms Setup, ST, QT, Arrhythmia, Advanced and PVC/SVC Alarms of the ECG menu, SpO2(2) and T2; no other tab of the menus is", () => {
    const marked = MENUS.flatMap((menu) => [
      ...menu.submenus.filter((tab) => tab.notice).map((tab) => `${menu.id}.${tab.id}`),
      ...menu.tabs.filter((tab) => tab.notice).map((tab) => `${menu.id}.${tab.id}`),
      ...menu.submenus.flatMap((submenu) =>
        submenu.tabs.filter((tab) => tab.notice).map((tab) => `${menu.id}.${tab.id}`),
      ),
    ]);
    expect(marked).toEqual([
      "alarmsSetup.arrhythmia",
      "alarmsSetup.pauseMonitoring",
      "ecg.st",
      "ecg.qt",
      "ecg.arrhythmia",
      "ecg.advanced",
      "ecg.pvcSvcAlarms",
      "spo2.spo2Second",
      "temperature.t2",
    ]);
  });

  it("B8-OPT-060 a release on ST, QT or Arrhythmia in the ECG menu shows the notice and the ECG submenu tab stays selected", () => {
    const rig = startOn();
    touch(rig, PLACES.hr);
    for (const index of [1, 2, 3]) {
      touch(rig, { x: 6 + 158 * index + 79, y: 174 });
      expect(messageKeys(rig)).toEqual(["notImplemented"]);
      expect(rig.snapshot().context.panel).toMatchObject({
        menu: "ecg",
        submenu: "ecg",
        tab: "setup",
      });
      rig.advance(3000);
    }
  });

  it("B8-OPT-064 every enabled button of the real menus shows the notice, raises an event, opens a submenu or selects a group; a tab shows the notice only when it is marked", () => {
    for (const menu of MENUS) {
      const controls = [
        ...menu.controls,
        ...menu.tabs.flatMap((tab) => tab.controls),
        ...menu.submenus.flatMap((submenu) => submenu.tabs.flatMap((tab) => tab.controls)),
      ];
      for (const control of controls) {
        if (control.kind === "button" && control.enabled) {
          expect(["notice", "event", "submenu", "group"]).toContain(control.outcome.kind);
        }
      }
    }
    const env = { menus: monitorB8Menus, values: NO_VALUES };
    const opened = panelStep(undefined, { type: "panel.open", menu: "alarmsSetup" }, env).state;
    for (const tab of ["alarmPriorities", "audibleVisual"]) {
      expect(panelStep(opened, { type: "panel.tab", level: "tab", id: tab }, env).effects).toEqual(
        [],
      );
    }
    for (const tab of ["arrhythmia", "pauseMonitoring"]) {
      expect(panelStep(opened, { type: "panel.tab", level: "tab", id: tab }, env).effects).toEqual([
        { type: "notice" },
      ]);
    }
  });

  it("B8-OPT-063 B8-SCR-044 the five windows of the factory page open the five menus; no window or menu of impedance respiration, invasive pressures or gases other than CO2 exists", () => {
    expect(WINDOW_MENUS).toEqual({
      hr: "ecg",
      spo2: "spo2",
      co2: "co2",
      temp: "temperature",
      nibp: "nibp",
    });
    expect(MENUS.map((menu) => menu.id).toSorted()).toEqual([
      "alarmsSetup",
      "co2",
      "ecg",
      "monitorSetup",
      "nibp",
      "procedures",
      "spo2",
      "temperature",
    ]);
  });

  it("B8-SCR-050 B8-ALM-160 the Alarms Setup key opens the panel at Alarm Limits with the focus on its first bar", () => {
    const rig = startOn();
    touch(rig, KEYS.alarmsSetup);
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "alarmsSetup", tab: "alarmLimits" });
    expect(focusOf(rig)).toBe("panel.control.bar.hr");
  });

  it("B8-SCR-044 B8-SCR-081 a touch on a parameter window opens its menu at its first submenu tab and tab with the focus on the first enabled control, or on the selected tab where the page is still empty", () => {
    for (const [place, menu, focus] of [
      ["hr", "ecg", "panel.control.vaLeadPosition"],
      ["spo2", "spo2", "panel.control.size"],
      ["co2", "co2", "panel.control.scale"],
      ["temp", "temperature", "panel.control.measurementOn"],
      ["nibp", "nibp", "panel.control.nibpAuto"],
    ] as const) {
      const rig = startOn();
      touch(rig, entryOf(PLACES, place));
      expect(rig.snapshot().context.panel?.menu).toBe(menu);
      expect(focusOf(rig)).toBe(focus);
    }
  });

  it("B8-SCR-020 B8-OPT-018 the icon slot of the alarm area opens Alarms Setup at Audible & Visual, and no other part of the alarm area does anything", () => {
    expect(ICON_SLOT_TAB).toBe("audibleVisual");
    const rig = startOn();
    touch(rig, PLACES.messageBox);
    expect(rig.snapshot().context.panel).toBeUndefined();
    touch(rig, PLACES.iconSlot);
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "alarmsSetup",
      tab: "audibleVisual",
    });
    expect(focusOf(rig)).toBe("panel.control.activateAll");
  });

  it("B8-SCR-070 B8-TMP-006 a menu with two rows of tabs opens on the first submenu tab and the first tab; T2 shows the notice and the selection stays", () => {
    const rig = startOn();
    touch(rig, PLACES.temp);
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "temperature",
      submenu: "t1",
      tab: "setup",
    });
    touch(rig, { x: 6 + 158 + 79, y: 174 });
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    expect(rig.snapshot().context.panel).toMatchObject({ submenu: "t1", tab: "setup" });
  });
});

describe("MonitorB8 texts of the menus", () => {
  it("B8-OPT-019 no label of the menu bar or of a menu names a network, other patients, a remote control, a keyboard, a further display, the patient module or a recorder, in any language", () => {
    const words =
      /network|patient module|remote|keyboard|recorder|monitors|síť|sítě|dálkov|klávesnic|rekordér|modul pacient|мереж|дистанц|клавіатур|реєстратор|модуль пацієнта/iu;
    for (const locale of ["en", "cs", "uk"]) {
      for (const menu of MENUS) {
        const keys = [
          menu.titleKey,
          ...menu.submenus.map((tab) => tab.labelKey),
          ...menu.tabs.map((tab) => tab.labelKey),
          ...menu.controls.flatMap((control) =>
            control.kind === "button" && control.labelKey !== undefined ? [control.labelKey] : [],
          ),
          ...menu.tabs.flatMap((tab) =>
            tab.controls.flatMap((control) =>
              control.kind === "button" && control.labelKey !== undefined ? [control.labelKey] : [],
            ),
          ),
        ];
        for (const key of keys) {
          expect(catalogueText(locale, key) ?? "", `${locale} ${key}`).not.toMatch(words);
        }
      }
    }
  });
});
