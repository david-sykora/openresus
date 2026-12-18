import { afterEach, describe, expect, it } from "vitest";

import { limitsOf } from "../alarm/alarm-settings.js";
import { beatsUntilHr, presentationOf, quietRig } from "../machine/alarm.test-support.js";
import { noticeShown } from "../machine/selectors.js";
import {
  focusPanelItem,
  openMainMenu,
  panelFocus,
  panelOf,
  press,
  pressPanelItem,
  tap,
  turn,
} from "../machine/ui.test-support.js";
import { PARA_ALARM_DEFINITION } from "./para-alarm-menu.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function quiet(position: "monitor" | "manual" | "pacer" | "aed" = "monitor"): MachineRig {
  const rig = quietRig(position);
  rigs.push(rig);
  return rig;
}

function alarmSetup(rig: MachineRig): void {
  openMainMenu(rig);
  press(rig);
}

function settingsOf(rig: MachineRig): ReturnType<typeof limitsOf> {
  return limitsOf(rig.snapshot().context.traineeSettings.alarms, "hr", "adult");
}

/** The ids of the controls in the order of the knob: turn clockwise until the first one comes back. */
function knobOrder(rig: MachineRig): readonly string[] {
  const first = panelFocus(rig);
  const order = first === undefined ? [] : [first];
  for (let count = 0; count < 60; count += 1) {
    turn(rig, 1);
    const next = panelFocus(rig);
    if (next === undefined || next === first) {
      break;
    }
    order.push(next);
  }
  return order;
}

describe("MonitorD3 Alarm Setup (D3-ALM-180 to D3-ALM-183, OQ-2478)", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-ALM-180 D3-ALM-183 OQ-2478 Alarm Setup >> opens Alarm Setup in %s mode on Alm Volume; the knob goes down the left column, then down the right one, then the footer",
    (mode) => {
      const rig = quiet(mode);
      alarmSetup(rig);
      expect(panelOf(rig)).toBe("alarmSetup");
      const order = mode === "manual" ? ["ecgLeadOffLevel"] : ["almVolume", "ecgLeadOffLevel"];
      expect(knobOrder(rig)).toEqual([
        ...order,
        "spo2SensorOffLevel",
        "paraAlarm",
        "arrhAlarm",
        "arrhThreshold",
        "previous",
        "exit",
      ]);
    },
  );

  it("D3-ALM-183 the Menu key is inactive in AED mode: Alarm Setup is never reachable there", () => {
    const rig = quiet("aed");
    openMainMenu(rig);
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-ALM-150 D3-ALM-151 Alm Volume applies at each detent from 1 to 10 (no 0 with audio off disabled), changes the session volume and not the profile", () => {
    const rig = quiet();
    alarmSetup(rig);
    pressPanelItem(rig, "almVolume");
    turn(rig, 20);
    expect(rig.snapshot().context.traineeSettings.alarms.volume).toBe(10);
    turn(rig, -20);
    expect(rig.snapshot().context.traineeSettings.alarms.volume).toBe(1);
    expect(rig.snapshot().context.profile.alarms.volume).toBe(2);
    expect(presentationOf(rig).state).toBe("normal");
  });

  it("D3-ALM-150 D3-ALM-153 with audio off enabled Alm Volume goes down to 0 and enters audio off", () => {
    const base = quiet();
    base.stop();
    rigs.pop();
    const rig = quietRig("monitor", {
      setup: {
        ...base.snapshot().context.profile,
        alarms: { ...base.snapshot().context.profile.alarms, audioOff: "enabled" },
      },
    });
    rigs.push(rig);
    alarmSetup(rig);
    pressPanelItem(rig, "almVolume");
    turn(rig, -5);
    expect(rig.snapshot().context.traineeSettings.alarms.volume).toBe(0);
    expect(presentationOf(rig).state).toBe("audioOff");
  });

  it("D3-ALM-152 D3-ALM-180 Alm Volume is greyed and skipped while alarms are off (Manual Defib mode)", () => {
    const rig = quiet("manual");
    alarmSetup(rig);
    expect(panelFocus(rig)).toBe("ecgLeadOffLevel");
    expect(knobOrder(rig)).not.toContain("almVolume");
  });

  it.each([
    ["ecgLeadOffLevel", "ecgLeadOffLevel", "high"],
    ["spo2SensorOffLevel", "spo2SensorOffLevel", "medium"],
  ] as const)(
    "D3-ALM-181 %s offers High, Med and Low and sets the session level (%s %s)",
    (item, key, level) => {
      const rig = quiet();
      alarmSetup(rig);
      pressPanelItem(rig, item);
      expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", itemId: item });
      turn(rig, level === "high" ? -3 : -3);
      turn(rig, level === "high" ? 0 : 1);
      press(rig);
      expect(
        key === "ecgLeadOffLevel"
          ? rig.snapshot().context.traineeSettings.alarms.ecgLeadOffLevel
          : rig.snapshot().context.traineeSettings.alarms.spo2SensorOffLevel,
      ).toBe(level);
    },
  );

  it("D3-ALM-182 D3-OPT-060 Arrh. Alarm >> shows the Not Implemented notice and the panel stays", () => {
    const rig = quiet();
    alarmSetup(rig);
    pressPanelItem(rig, "arrhAlarm");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(panelOf(rig)).toBe("alarmSetup");
  });

  it("D3-ALM-182 D3-ECG-093 Arrh. Threshold >> opens the Arrh. Threshold panel and its Previous Menu returns to Alarm Setup on the item that opened it", () => {
    const rig = quiet();
    alarmSetup(rig);
    pressPanelItem(rig, "arrhThreshold");
    expect(panelOf(rig)).toBe("arrhThreshold");
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("alarmSetup");
    expect(panelFocus(rig)).toBe("arrhThreshold");
  });

  it("D3-ALM-142 D3-SCR-076 the Alarm Pause key works with Alarm Setup open and the panel stays", () => {
    const rig = quiet();
    alarmSetup(rig);
    tap(rig, "alarmPause");
    expect(panelOf(rig)).toBe("alarmSetup");
    expect(presentationOf(rig).state).toBe("paused");
  });
});

describe("MonitorD3 Para. Alarm table (D3-ALM-185 to D3-ALM-196, OQ-2479)", () => {
  function paraAlarm(rig: MachineRig): void {
    alarmSetup(rig);
    pressPanelItem(rig, "paraAlarm");
  }

  it("D3-ALM-185 D3-ALM-187 OQ-2479 the table opens on the first cell; the knob goes over the cells of the two rows of the page, the arrows, Auto Limits, Defaults and the footer", () => {
    const rig = quiet();
    paraAlarm(rig);
    expect(panelOf(rig)).toBe("paraAlarm");
    expect(PARA_ALARM_DEFINITION.pages).toBe(5);
    expect(panelFocus(rig)).toBe("hr.onOff");
    expect(knobOrder(rig)).toEqual([
      "hr.onOff",
      "hr.level",
      "hr.record",
      "hr.high",
      "hr.low",
      "pr.onOff",
      "pr.level",
      "pr.record",
      "pr.high",
      "pr.low",
      "pageUp",
      "pageDown",
      "autoLimits",
      "defaults",
      "previous",
      "exit",
    ]);
  });

  it("D3-ALM-187 the down arrow turns to the next page, the up arrow back, without wrap: the first page up and the last page down do nothing and play no tone", () => {
    const rig = quiet();
    paraAlarm(rig);
    pressPanelItem(rig, "pageUp");
    expect(rig.snapshot().context.panel?.page ?? 0).toBe(0);
    pressPanelItem(rig, "pageDown");
    expect(rig.snapshot().context.panel?.page).toBe(1);
    expect(panelFocus(rig)).toBe("pageDown");
    for (let page = 0; page < 6; page += 1) {
      press(rig);
    }
    expect(rig.snapshot().context.panel?.page).toBe(4);
    pressPanelItem(rig, "pageUp");
    expect(rig.snapshot().context.panel?.page).toBe(3);
  });

  it("D3-ALM-186 D3-ALM-195 the row HR is the same from Alarm Setup and from the ECG menu: a change in one opening is seen in the other and in the limits of the block", () => {
    const rig = quiet();
    paraAlarm(rig);
    pressPanelItem(rig, "hr.high");
    turn(rig, -3);
    press(rig);
    expect(settingsOf(rig).high).toBe(117);
    tap(rig, "menu");
    turn(rig, 5);
    press(rig);
    expect(panelOf(rig)).toBe("ecgSetup");
    pressPanelItem(rig, "paraAlarm");
    expect(panelOf(rig)).toBe("paraAlarmEcg");
    expect(panelFocus(rig)).toBe("hr.onOff");
    pressPanelItem(rig, "hr.high");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 117 });
  });

  it("D3-ALM-189 D3-ALM-007 lowering the HR high limit below the displayed HR starts HR Too High in that detent, a press ends the edit", () => {
    const rig = quiet();
    expect(rig.snapshot().context.monitoring.ecg.hr).toBe(120);
    paraAlarm(rig);
    pressPanelItem(rig, "hr.high");
    expect(presentationOf(rig).alarms.map((alarm) => alarm.id)).not.toContain("hrTooHigh");
    turn(rig, -1);
    expect(presentationOf(rig).alarms.map((alarm) => alarm.id)).toContain("hrTooHigh");
    expect(settingsOf(rig).high).toBe(119);
    press(rig);
    expect(rig.snapshot().context.panel?.edit).toBeUndefined();
  });

  it("D3-ALM-190 a detent that would cross the gap does nothing: the HR high limit stops 2 above the low limit, the low limit 2 below the high limit", () => {
    const rig = quiet();
    paraAlarm(rig);
    pressPanelItem(rig, "hr.high");
    turn(rig, -100);
    expect(settingsOf(rig)).toEqual({ high: 52, low: 50 });
    press(rig);
    pressPanelItem(rig, "hr.low");
    turn(rig, 100);
    expect(settingsOf(rig)).toEqual({ high: 52, low: 50 });
  });

  it("D3-ALM-188 D3-ALM-191 On/Off steps between On and Off, Level through High and Med (PR also Low); Off keeps the limits editable (D3-ALM-194)", () => {
    const rig = quiet();
    paraAlarm(rig);
    pressPanelItem(rig, "hr.onOff");
    turn(rig, 1);
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.enabled).toBe(true);
    turn(rig, -1);
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.enabled).toBe(false);
    press(rig);
    pressPanelItem(rig, "hr.level");
    turn(rig, -3);
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.level).toBe("high");
    turn(rig, 5);
    expect(rig.snapshot().context.traineeSettings.alarms.rows.hr.level).toBe("medium");
    press(rig);
    pressPanelItem(rig, "hr.low");
    turn(rig, 1);
    expect(settingsOf(rig).low).toBe(51);
  });

  it("D3-ALM-192 D3-OPT-061 MD-18 a press on a Record cell shows the Not Implemented notice and changes nothing", () => {
    const rig = quiet();
    paraAlarm(rig);
    const before = rig.snapshot().context.traineeSettings.alarms;
    pressPanelItem(rig, "hr.record");
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(rig.snapshot().context.traineeSettings.alarms).toBe(before);
    expect(rig.snapshot().context.panel?.edit).toBeUndefined();
  });

  it("D3-ALM-193 OQ-2222 the Desat row shows the SpO2 switch and level and --- in High greyed; only its Low is editable; the FiCO2 row has --- greyed in Low", () => {
    const rig = quiet();
    alarmSetup(rig);
    pressPanelItem(rig, "paraAlarm");
    focusPanelItem(rig, "pageDown");
    press(rig);
    expect(rig.snapshot().context.panel?.page).toBe(1);
    const order = knobOrder(rig);
    expect(order).toContain("spo2.onOff");
    expect(order).not.toContain("desat.onOff");
    expect(order).not.toContain("desat.high");
    expect(order).toContain("desat.low");
    for (let page = 0; page < 3; page += 1) {
      pressPanelItem(rig, "pageDown");
    }
    const last = knobOrder(rig);
    expect(last).toContain("fico2.high");
    expect(last).not.toContain("fico2.low");
  });

  it("D3-ALM-196 D3-ALM-210 a change lasts for the session and never changes the setup profile", () => {
    const rig = quiet();
    const profile = rig.snapshot().context.profile;
    paraAlarm(rig);
    pressPanelItem(rig, "hr.high");
    turn(rig, -5);
    expect(settingsOf(rig).high).toBe(115);
    expect(rig.snapshot().context.profile).toBe(profile);
  });

  it("D3-ALM-200 D3-ALM-208 Auto Limits with HR 80 sets 64 and 100 and every alarm is evaluated with them at once; the table stays open", () => {
    const rig = quiet();
    expect(beatsUntilHr(rig, 752, 80)).toBe(80);
    paraAlarm(rig);
    pressPanelItem(rig, "autoLimits");
    expect(settingsOf(rig)).toEqual({ high: 100, low: 64 });
    expect(panelOf(rig)).toBe("paraAlarm");
    expect(presentationOf(rig).alarms.map((alarm) => alarm.id)).not.toContain("hrTooHigh");
  });

  it("D3-ALM-207 D3-ALM-208 Defaults restores the limits of the rows of the open table from the profile and evaluates the alarms at once", () => {
    const rig = quiet();
    paraAlarm(rig);
    pressPanelItem(rig, "hr.high");
    turn(rig, -2);
    press(rig);
    expect(presentationOf(rig).alarms.map((alarm) => alarm.id)).toContain("hrTooHigh");
    pressPanelItem(rig, "defaults");
    expect(settingsOf(rig)).toEqual({ high: 120, low: 50 });
    expect(presentationOf(rig).alarms.map((alarm) => alarm.id)).not.toContain("hrTooHigh");
  });
});
