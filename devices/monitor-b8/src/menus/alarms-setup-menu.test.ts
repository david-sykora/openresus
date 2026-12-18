import { afterEach, describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { withLimitSetting } from "../alarm/alarm-settings.js";
import { catalogueText } from "../catalogue.test-support.js";
import { withStartMode } from "../machine/machine-rig.test-support.js";
import { panelViewOf } from "../machine/selectors.js";
import { ALARMS_SETUP_MENU } from "./alarms-setup-menu.js";
import {
  controlOf,
  noticeShown,
  openAlarmsSetup,
  pageControls,
  stopMenuRigs,
  valueOf,
} from "./menu-rig.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ButtonControl } from "./menu-definition.js";

afterEach(stopMenuRigs);

/** The ids of the controls of the page, in the order of the knob (column by column). */
function ids(rig: MachineRig): readonly string[] {
  return pageControls(rig).map((control) => control.id);
}

function buttonOf(rig: MachineRig, id: string): ButtonControl {
  const control = controlOf(rig, id);
  if (control.kind !== "button") {
    throw new Error(`${id} is not a button`);
  }
  return control;
}

function undoEnabled(rig: MachineRig): boolean {
  return buttonOf(rig, "undoSettings").enabled;
}

function open(rig: MachineRig, control: string): void {
  rig.send({ type: "panel.activate", control });
}

describe("MonitorB8 Alarms Setup: the tabs (B8-ALM-160, B8-ALM-161)", () => {
  it("B8-ALM-160 the panel opens at Alarm Limits; the five tabs read Alarm Limits, Alarm Priorities, Arrhythmia, Audible & Visual, Pause Monitoring left to right", () => {
    const rig = openAlarmsSetup();
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "alarmsSetup", tab: "alarmLimits" });
    expect(catalogueText("en", ALARMS_SETUP_MENU.titleKey)).toBe("Alarms Setup");
    expect(
      ALARMS_SETUP_MENU.tabs.map((tab) => catalogueText("en", tab.labelKey)?.replace("\n", " ")),
    ).toEqual([
      "Alarm Limits",
      "Alarm Priorities",
      "Arrhythmia",
      "Audible & Visual",
      "Pause Monitoring",
    ]);
  });

  it("B8-ALM-160 B8-ALM-087 the icon slot opens the panel at Audible & Visual", () => {
    const rig = openAlarmsSetup();
    rig.send({ type: "key.home" });
    rig.send({ type: "alarmsSetup.open" });
    expect(rig.snapshot().context.panel).toMatchObject({
      menu: "alarmsSetup",
      tab: "audibleVisual",
    });
    expect(ids(rig)).toContain("activateAll");
  });

  it("B8-ALM-161 Arrhythmia and Pause Monitoring show the Not Implemented notice by touch and by knob press; the selected tab and its page stay", () => {
    const rig = openAlarmsSetup();
    for (const tab of ["arrhythmia", "pauseMonitoring"]) {
      rig.send({ type: "panel.tab", level: "tab", id: tab });
      expect(noticeShown(rig), tab).toBe(true);
      expect(rig.snapshot().context.panel).toMatchObject({ tab: "alarmLimits" });
      expect(ids(rig)).toContain("autoLimits");
      rig.advance(3000);
      expect(noticeShown(rig)).toBe(false);
    }
  });
});

describe("MonitorB8 Alarms Setup: Alarm Limits (B8-ALM-162, B8-ALM-165, B8-ALM-166)", () => {
  it("B8-ALM-162 OQ-1247 with the factory profile there are ten bars in the order HR ECG, HR ECG Crit., SpO2, SpO2 Crit., NIBP Sys, NIBP Mean, NIBP Dia, CO2 ET, RR CO2, T1: seven in the first row, three in the second, and no PR SpO2", () => {
    const rig = openAlarmsSetup();
    const bars = pageControls(rig).filter((control) => control.kind === "bar");
    expect(bars.map((bar) => bar.id)).toEqual([
      "bar.hr",
      "bar.hrCritical",
      "bar.spo2",
      "bar.spo2Critical",
      "bar.nibpSys",
      "bar.nibpMean",
      "bar.nibpDia",
      "bar.etco2",
      "bar.rrCo2",
      "bar.t1",
    ]);
    expect(bars.map((bar) => bar.row)).toEqual([0, 0, 0, 0, 0, 0, 0, 3.5, 3.5, 3.5]);
    expect(bars.map((bar) => bar.x)).toEqual([30, 114, 198, 282, 366, 450, 534, 30, 114, 198]);
  });

  it("B8-ALM-162 B8-ALM-004 an alarm that is on gets a bar and an alarm that is off has none: switching on PR SpO2 adds its bar after SpO2 Crit. and switching off T1 removes its bar", () => {
    const withPr = openAlarmsSetup(
      undefined,
      withStartMode("instant", {
        ...monitorB8FactoryProfile,
        alarms: withLimitSetting(monitorB8FactoryProfile, "prSpo2", { enabled: true }).alarms,
      }),
    );
    expect(ids(withPr).filter((id) => id.startsWith("bar."))).toEqual([
      "bar.hr",
      "bar.hrCritical",
      "bar.spo2",
      "bar.spo2Critical",
      "bar.prSpo2",
      "bar.nibpSys",
      "bar.nibpMean",
      "bar.nibpDia",
      "bar.etco2",
      "bar.rrCo2",
      "bar.t1",
    ]);
    const rig = openAlarmsSetup();
    rig.send({
      type: "trainee.settingsChanged",
      settings: withLimitSetting(rig.snapshot().context.settings, "t1", { enabled: false }),
    });
    expect(ids(rig)).not.toContain("bar.t1");
  });

  it("B8-ALM-165 touching a bar opens the menu of its parameter at its alarm tab with the focus on the high limit of its alarm: the ECG bars the table HR/PR Alarms, SpO2 and PR the SpO2 tab Alarms, the NIBP bars the NIBP tab Alarms, CO2 and RR the CO2 tab Alarms, T1 the temperature tab Alarms", () => {
    const cases = [
      ["bar.hr", { menu: "ecg", submenu: "ecg", tab: "hrPrAlarms" }, "panel.control.hr.high"],
      ["bar.hrCritical", { menu: "ecg", tab: "hrPrAlarms" }, "panel.control.hrCritical.high"],
      ["bar.spo2", { menu: "spo2", submenu: "spo2", tab: "alarms" }, "panel.control.spo2.high"],
      ["bar.spo2Critical", { menu: "spo2", tab: "alarms" }, "panel.control.spo2Critical.high"],
      ["bar.nibpSys", { menu: "nibp", tab: "alarms" }, "panel.control.nibpSys.high"],
      ["bar.nibpMean", { menu: "nibp", tab: "alarms" }, "panel.control.nibpMean.high"],
      ["bar.nibpDia", { menu: "nibp", tab: "alarms" }, "panel.control.nibpDia.high"],
      ["bar.etco2", { menu: "co2", submenu: "co2", tab: "alarms" }, "panel.control.etco2.high"],
      ["bar.rrCo2", { menu: "co2", tab: "alarms" }, "panel.control.rrCo2.high"],
      ["bar.t1", { menu: "temperature", submenu: "t1", tab: "alarms" }, "panel.control.t1.high"],
    ] as const;
    for (const [bar, panel, focus] of cases) {
      const rig = openAlarmsSetup();
      open(rig, bar);
      expect(rig.snapshot().context.panel, bar).toMatchObject({ ...panel, mode: "panel" });
      expect(rig.snapshot().context.panel?.parent, bar).toBeUndefined();
      expect(rig.snapshot().context.focus, bar).toBe(focus);
      expect(noticeShown(rig)).toBe(false);
    }
  });

  it("B8-ALM-165 the bar of PR SpO2 opens the SpO2 tab Alarms at its PR column", () => {
    const rig = openAlarmsSetup(
      undefined,
      withStartMode("instant", {
        ...monitorB8FactoryProfile,
        alarms: withLimitSetting(monitorB8FactoryProfile, "prSpo2", { enabled: true }).alarms,
      }),
    );
    open(rig, "bar.prSpo2");
    expect(rig.snapshot().context.panel).toMatchObject({ menu: "spo2", tab: "alarms" });
    expect(rig.snapshot().context.focus).toBe("panel.control.prSpo2.high");
  });

  it("B8-ALM-166 below the bars stand Auto Limits, Default Limits, Undo Settings (disabled) and the next-page key (always disabled, no label: it shows a triangle, one page holds all bars); Close is the exit key", () => {
    const rig = openAlarmsSetup();
    const keys = pageControls(rig).filter((control) => control.kind === "button");
    expect(keys.map((key) => [key.id, key.enabled, key.row])).toEqual([
      ["autoLimits", true, 7],
      ["defaultLimits", true, 7],
      ["undoSettings", false, 7],
      ["nextPage", false, 7],
    ]);
    expect(
      keys.map((key) => (key.labelKey === undefined ? "" : catalogueText("en", key.labelKey))),
    ).toEqual(["Auto Limits", "Default Limits", "Undo Settings", ""]);
    rig.send({ type: "panel.exit" });
    expect(rig.snapshot().context.panel).toBeUndefined();
  });

  it("B8-ALM-166 B8-ALM-194 Undo Settings is disabled until Auto Limits or Default Limits was used in this opening, is enabled after either, and is disabled again after Undo Settings", () => {
    for (const button of ["autoLimits", "defaultLimits"]) {
      const rig = openAlarmsSetup();
      expect(undoEnabled(rig)).toBe(false);
      open(rig, "undoSettings");
      expect(rig.snapshot().context.limitUndo).toBeUndefined();
      open(rig, button);
      expect(undoEnabled(rig), button).toBe(true);
      open(rig, "undoSettings");
      expect(undoEnabled(rig), button).toBe(false);
    }
  });

  it("B8-ALM-194 OQ-1486 Undo Settings is disabled again after the panel closes or another menu replaces it, and after the tabs of the panel were visited it stays enabled", () => {
    const rig = openAlarmsSetup();
    open(rig, "autoLimits");
    rig.send({ type: "panel.tab", level: "tab", id: "audibleVisual" });
    rig.send({ type: "panel.tab", level: "tab", id: "alarmLimits" });
    expect(undoEnabled(rig)).toBe(true);
    rig.send({ type: "key.home" });
    expect(rig.snapshot().context.limitUndo).toBeUndefined();
    rig.send({ type: "panel.open", menu: "alarmsSetup" });
    expect(undoEnabled(rig)).toBe(false);
    open(rig, "defaultLimits");
    rig.send({ type: "window.open", window: "hr" });
    expect(rig.snapshot().context.limitUndo).toBeUndefined();
    rig.send({ type: "panel.open", menu: "alarmsSetup" });
    expect(undoEnabled(rig)).toBe(false);
  });

  it("B8-ALM-166 the disabled keys take no touch and the knob skips them", () => {
    const rig = openAlarmsSetup();
    open(rig, "nextPage");
    open(rig, "undoSettings");
    expect(rig.snapshot().context.limitUndo).toBeUndefined();
    expect(noticeShown(rig)).toBe(false);
    expect(valueOf(rig, "nextPage")).toBeUndefined();
  });

  it("B8-ALM-163 B8-ALM-188 the values the bars read are the limits of the settings in force: the panel gives the limits of all eleven alarms", () => {
    const rig = openAlarmsSetup();
    const limits = panelViewOf(rig.snapshot().context)?.values.limits;
    expect(limits?.size).toBe(11);
    expect(limits?.get("hr")).toEqual({ enabled: true, high: 150, low: 50 });
    expect(limits?.get("spo2")).toEqual({ enabled: true, high: "off", low: 90 });
  });
});
