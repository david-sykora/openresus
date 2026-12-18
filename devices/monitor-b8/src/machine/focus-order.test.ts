import { describe, expect, it } from "vitest";

import { testMenus, valuesOf } from "../menus/test-menus.test-support.js";
import { KEYS, PLACES, focusOf, messageKeys, startOn, touch } from "./panel.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** The ids the focus visits with `count` detents from where it is, `delta` apart. */
function visit(rig: MachineRig, count: number, delta: -1 | 1 = 1): readonly (string | undefined)[] {
  const visited: (string | undefined)[] = [];
  for (let step = 0; step < count; step += 1) {
    rig.send({ type: "knob.rotate", delta });
    visited.push(focusOf(rig));
  }
  return visited;
}

const MAIN_ORDER = [
  "patientBox",
  "window.hr",
  "window.spo2",
  "window.co2",
  "window.temp",
  "window.nibp",
  "key.home",
  "key.alarmsSetup",
  "key.monitorSetup",
  "key.procedures",
  "key.dataPages",
  "key.trends",
  "key.printWaveforms",
  "key.freezeSnapshot",
  "key.nibpStart",
  "key.nibpAuto",
  "key.zeroAll",
  "key.audioPause",
] as const;

describe("MonitorB8 knob order without a panel", () => {
  it("B8-SCR-088 B8-CTL-035 B8-CTL-037 the knob visits the patient box, the windows top to bottom and left to right, then the twelve keys left to right, and wraps; nothing is focused before the first detent", () => {
    const rig = startOn();
    expect(focusOf(rig)).toBeUndefined();
    expect(visit(rig, MAIN_ORDER.length + 2)).toEqual([...MAIN_ORDER, "patientBox", "window.hr"]);
  });

  it("B8-SCR-088 B8-CTL-037 counter-clockwise from nothing goes to the audio pause key and reverses the order", () => {
    const rig = startOn();
    expect(visit(rig, 3, -1)).toEqual(["key.audioPause", "key.zeroAll", "key.nibpAuto"]);
    const full = startOn();
    full.send({ type: "knob.rotate", delta: 1 });
    expect(visit(full, MAIN_ORDER.length, -1)).toEqual([...MAIN_ORDER].reverse());
  });

  it("B8-CTL-035 a press on a focused window opens its menu and a press on a focused key acts as the key", () => {
    const window = startOn();
    visit(window, 2);
    expect(focusOf(window)).toBe("window.hr");
    window.send({ type: "knob.press" });
    expect(window.snapshot().context.panel?.menu).toBe("ecg");
    const key = startOn();
    visit(key, 9);
    expect(focusOf(key)).toBe("key.monitorSetup");
    key.send({ type: "knob.press" });
    expect(key.snapshot().context.panel?.menu).toBe("monitorSetup");
    const notice = startOn();
    visit(notice, 11);
    expect(focusOf(notice)).toBe("key.dataPages");
    notice.send({ type: "knob.press" });
    expect(messageKeys(notice)).toEqual(["notImplemented"]);
    expect(focusOf(notice)).toBe("key.dataPages");
  });
});

describe("MonitorB8 knob order inside an open panel", () => {
  it("B8-SCR-082 B8-CTL-036 OQ-1055 in Monitor Setup the knob visits the tabs left to right, the left column top to bottom, the right column, the exit key, and wraps to the first tab; the keys and windows are not visited", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    expect(focusOf(rig)).toBe("panel.control.screenSetup");
    expect(visit(rig, 14)).toEqual([
      "panel.control.colors",
      "panel.control.soundVolumes",
      "panel.control.parameterSetup",
      "panel.control.touchscreenOff",
      "panel.control.batteryStatus",
      "panel.control.admitDischarge",
      "panel.control.standby",
      "panel.control.printing",
      "panel.exit",
      "panel.tab.mainSetup",
      "panel.tab.defaultsService",
      "panel.control.screenSetup",
      "panel.control.colors",
      "panel.control.soundVolumes",
    ]);
  });

  it("B8-SCR-082 counter-clockwise reverses the order of the panel and wraps from the first tab to the exit key", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    expect(visit(rig, 3, -1)).toEqual([
      "panel.tab.defaultsService",
      "panel.tab.mainSetup",
      "panel.exit",
    ]);
  });

  it("B8-SCR-082 B8-OPT-053 in Procedures the knob skips Catheter Insertion and Wedge, has no tab row, and wraps from the exit key to the first control", () => {
    const rig = startOn();
    touch(rig, KEYS.procedures);
    expect(focusOf(rig)).toBe("panel.control.cardiacOutput");
    expect(visit(rig, 7)).toEqual([
      "panel.control.twelveLeadAnalysis",
      "panel.control.stTrends",
      "panel.control.spirometryLoops",
      "panel.control.timers",
      "panel.exit",
      "panel.control.cardiacOutput",
      "panel.control.twelveLeadAnalysis",
    ]);
  });

  it("B8-SCR-082 B8-SCR-070 OQ-1060 OQ-1055 a menu with two rows of tabs visits the submenu tabs left to right, then the tabs left to right, then the exit key; the content of the ECG menu comes after the tabs in the cycle, with the disabled lead lists and the disabled button skipped", () => {
    const rig = startOn();
    touch(rig, PLACES.hr);
    expect(focusOf(rig)).toBe("panel.control.vaLeadPosition");
    expect(visit(rig, 11)).toEqual([
      "panel.control.ecgSource",
      "panel.control.beatVolume",
      "panel.control.beatSource",
      "panel.control.size",
      "panel.control.hemoSweepSpeed",
      "panel.control.twelveLeadAnalysis",
      "panel.control.allEcgWaveforms",
      "panel.exit",
      "panel.submenu.ecg",
      "panel.submenu.st",
      "panel.submenu.qt",
    ]);
    expect(visit(rig, 6)).toEqual([
      "panel.submenu.arrhythmia",
      "panel.tab.setup",
      "panel.tab.advanced",
      "panel.tab.hrPrAlarms",
      "panel.tab.pvcSvcAlarms",
      "panel.control.vaLeadPosition",
    ]);
  });

  it("B8-SCR-082 B8-ALM-160 B8-ALM-162 B8-ALM-166 the knob in Alarms Setup visits the five tabs left to right, then the controls of the page column by column and the exit key; Undo Settings and the next-page key are disabled and skipped", () => {
    const rig = startOn();
    touch(rig, KEYS.alarmsSetup);
    expect(focusOf(rig)).toBe("panel.control.bar.hr");
    expect(visit(rig, 18)).toEqual([
      "panel.control.bar.etco2",
      "panel.control.autoLimits",
      "panel.control.bar.hrCritical",
      "panel.control.bar.rrCo2",
      "panel.control.bar.spo2",
      "panel.control.bar.t1",
      "panel.control.defaultLimits",
      "panel.control.bar.spo2Critical",
      "panel.control.bar.nibpSys",
      "panel.control.bar.nibpMean",
      "panel.control.bar.nibpDia",
      "panel.exit",
      "panel.tab.alarmLimits",
      "panel.tab.alarmPriorities",
      "panel.tab.arrhythmia",
      "panel.tab.audibleVisual",
      "panel.tab.pauseMonitoring",
      "panel.control.bar.hr",
    ]);
  });

  it("B8-SCR-082 B8-ALM-169 the knob on Audible & Visual visits the two keys, the five radio buttons and then the three spinners (x 72, then x 443), column by column, and then the exit key", () => {
    const rig = startOn();
    touch(rig, KEYS.alarmsSetup);
    rig.send({ type: "panel.tab", level: "tab", id: "audibleVisual" });
    expect(focusOf(rig)).toBe("panel.control.activateAll");
    expect(visit(rig, 11)).toEqual([
      "panel.control.pauseAll5",
      "panel.control.audioOff.none",
      "panel.control.audioOff.apnea",
      "panel.control.audioOff.ecg",
      "panel.control.audioOff.apneaEcg",
      "panel.control.audioOff.all",
      "panel.control.volumeHighMedium",
      "panel.control.volumeLow",
      "panel.control.lightPercent",
      "panel.exit",
      "panel.tab.alarmLimits",
    ]);
  });

  it("B8-SCR-082 the engine orders the controls of a page column by column, skipping a disabled one: left column top to bottom, then the right column", () => {
    const rig = startOn(testMenus(valuesOf()));
    rig.send({ type: "panel.open", menu: "test" });
    expect(focusOf(rig)).toBe("panel.control.list");
    expect(visit(rig, 13)).toEqual([
      "panel.control.spinner",
      "panel.control.volume",
      "panel.control.selection",
      "panel.control.check",
      "panel.control.radioA",
      "panel.control.radioB",
      "panel.control.open",
      "panel.control.notice",
      "panel.exit",
      "panel.tab.controls",
      "panel.tab.other",
      "panel.tab.empty",
      "panel.tab.notice",
    ]);
  });

  it("B8-SCR-083 B8-SCR-084 a knob press on a tab selects it and moves the focus to the first enabled control of its page", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    visit(rig, 11);
    expect(focusOf(rig)).toBe("panel.tab.defaultsService");
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel?.tab).toBe("defaultsService");
    expect(focusOf(rig)).toBe("panel.control.defaultSetup");
    expect(visit(rig, 5)).toEqual([
      "panel.control.ipCalibration",
      "panel.control.serviceCalibrations",
      "panel.control.service",
      "panel.exit",
      "panel.tab.mainSetup",
    ]);
  });

  it("B8-SCR-083 B8-OPT-022 a knob press on a button of Monitor Setup shows the notice, keeps the panel and the focus on the button", () => {
    const rig = startOn();
    touch(rig, KEYS.monitorSetup);
    visit(rig, 3);
    expect(focusOf(rig)).toBe("panel.control.parameterSetup");
    rig.send({ type: "knob.press" });
    expect(messageKeys(rig)).toEqual(["notImplemented"]);
    expect(rig.snapshot().context.panel?.menu).toBe("monitorSetup");
    expect(focusOf(rig)).toBe("panel.control.parameterSetup");
  });

  it("B8-SCR-083 B8-SCR-077 a knob press on the exit key closes the panel and the focus goes to the patient box", () => {
    const rig = startOn();
    touch(rig, KEYS.procedures);
    visit(rig, 5);
    expect(focusOf(rig)).toBe("panel.exit");
    rig.send({ type: "knob.press" });
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(focusOf(rig)).toBe("patientBox");
  });

  it("B8-SCR-083 B8-SCR-085 a knob press on a check box toggles it and on a radio button selects it", () => {
    const rig = startOn(testMenus(valuesOf()));
    rig.send({ type: "panel.open", menu: "test" });
    visit(rig, 4);
    expect(focusOf(rig)).toBe("panel.control.check");
    rig.send({ type: "knob.press" });
    visit(rig, 2);
    rig.send({ type: "knob.press" });
    expect(rig.events).toContainEqual({ type: "panel.valueSet", control: "check", value: 1 });
    expect(rig.events).toContainEqual({ type: "panel.valueSet", control: "mode", value: 1 });
  });

  it("B8-CTL-036 B8-SCR-089 after the panel closed the knob continues from the patient box on the main screen", () => {
    const rig = startOn();
    touch(rig, KEYS.procedures);
    touch(rig, KEYS.home);
    expect(visit(rig, 2)).toEqual(["window.hr", "window.spo2"]);
  });
});
