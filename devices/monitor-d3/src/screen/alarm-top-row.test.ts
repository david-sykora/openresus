import { afterEach, describe, expect, it } from "vitest";

import { entry, presentationWith } from "../alarm/alarm-signals.test-support.js";
import { createRig, createRunningRig } from "../machine/machine-rig.test-support.js";
import { alarmMessageTextOf, alarmTopRowOf } from "./alarm-top-row.js";
import { translator } from "./screen.test-support.js";

import type { PresentedAlarm } from "../alarm/alarm-presentation.js";
import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { AlarmTopRow } from "./alarm-top-row.js";
import type { AlarmAreaView } from "./screen-views.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

function running(): MachineRig {
  const rig = createRunningRig("monitor");
  rigs.push(rig);
  return rig;
}

const EN = translator("en");

describe("MonitorD3 alarm messages: the text of an area message", () => {
  it("D3-ALM-092 OQ-2206 a physiological message is its level marks, one space and the text; a technical message is the text alone", () => {
    expect(alarmMessageTextOf(entry({ messageKey: "asystole", priority: "high" }), EN, 0)).toBe(
      "*** Asystole",
    );
    expect(alarmMessageTextOf(entry({ messageKey: "hrTooLow", priority: "medium" }), EN, 0)).toBe(
      "** HR Too Low",
    );
    expect(alarmMessageTextOf(entry({ messageKey: "noPulse", priority: "low" }), EN, 0)).toBe(
      "* No Pulse",
    );
    expect(
      alarmMessageTextOf(
        entry({ kind: "tech", messageKey: "spo2SensorOff", priority: "low" }),
        EN,
        0,
      ),
    ).toBe("SpO2 Sensor Off");
  });

  it("D3-ALM-095 OQ-2206 OQ-2481 an acknowledged message shows the check mark and one space before its message: √ ** HR Too Low, √ No Battery", () => {
    expect(
      alarmMessageTextOf(
        entry({ messageKey: "hrTooLow", status: "acknowledged", ackMark: true }),
        EN,
        0,
      ),
    ).toBe("√ ** HR Too Low");
    expect(
      alarmMessageTextOf(
        entry({ kind: "tech", messageKey: "noBattery", status: "acknowledged", ackMark: true }),
        EN,
        0,
      ),
    ).toBe("√ No Battery");
  });

  it("D3-ALM-096 OQ-2206 OQ-2481 a latched message shows after its text one space and the time of its last trigger as hh:mm:ss (24 h), at 23:59:59 and at 00:00:00", () => {
    const latched = (atMs: number, wallOffsetMs = 0): string =>
      alarmMessageTextOf(
        entry({ messageKey: "hrTooHigh", status: "latched", lastTriggeredMs: atMs }),
        EN,
        wallOffsetMs,
      );
    expect(latched(86_399_000)).toBe("** HR Too High 23:59:59");
    expect(latched(86_400_000)).toBe("** HR Too High 00:00:00");
    expect(latched(3_723_000)).toBe("** HR Too High 01:02:03");
    expect(latched(3000, Date.UTC(2020, 7, 14, 16, 8, 42))).toBe("** HR Too High 16:08:45");
  });
});

describe("MonitorD3 alarm top row: the areas and the status symbol", () => {
  it("D3-ALM-090 D3-ALM-093 an area without a message shows the background and a message is a box of its level: high red, medium and low yellow in the physiological area; high red, medium yellow, low blue in the technical area; a special alarm the high fill", () => {
    const rig = running();
    const top = (alarms: Partial<PresentedAlarm>[]): AlarmTopRow =>
      alarmTopRowOf(rig.snapshot(), presentationWith(alarms.map((alarm) => entry(alarm))), 0, EN);
    expect(top([])).toEqual({ symbol: undefined, phys: undefined, tech: undefined });
    for (const level of ["high", "medium", "low"] as const) {
      expect(top([{ messageKey: "hrTooHigh", priority: level }]).phys).toMatchObject({
        look: "box",
        level,
      });
      expect(
        top([{ id: "spo2SensorOff", messageKey: "spo2SensorOff", kind: "tech", priority: level }])
          .tech,
      ).toMatchObject({ look: "box", level });
    }
    expect(
      top([{ id: "lowBattery", messageKey: "lowBattery", kind: "special", priority: "low" }]).tech,
    ).toMatchObject({ look: "box", level: "high" });
  });

  it("D3-ALM-094 a cleared class B alarm is its text without a box in the technical area, in turn with the other messages", () => {
    const rig = running();
    const prompt = entry({
      id: "spo2SensorOff",
      messageKey: "spo2SensorOff",
      kind: "tech",
      alarmClass: "B",
      status: "deactivated",
      prompt: true,
      priority: "low",
    });
    const other = entry({
      id: "noBattery",
      messageKey: "noBattery",
      kind: "tech",
      priority: "medium",
    });
    const at = (ms: number): AlarmAreaView | undefined =>
      alarmTopRowOf(rig.snapshot(), presentationWith([other, prompt]), ms, EN).tech;
    expect(at(0)).toMatchObject({ look: "box", text: "No Battery" });
    expect(at(2000)).toEqual({ look: "plain", text: "SpO2 Sensor Off", level: "low" });
    expect(at(1999)?.look).toBe("box");
  });

  it("D3-ALM-091 D3-MSG-002 D3-MSG-003 the messages of an area turn every 2000 ms in rank order, exactly at 1999 and 2000 ms", () => {
    const rig = running();
    const presentation = presentationWith([
      entry({ messageKey: "asystole", priority: "high" }),
      entry({ id: "hrTooLow", messageKey: "hrTooLow" }),
    ]);
    const shown = (ms: number): string | undefined =>
      alarmTopRowOf(rig.snapshot(), presentation, ms, EN).phys?.text;
    expect([0, 1999, 2000, 3999, 4000].map(shown)).toEqual([
      "*** Asystole",
      "*** Asystole",
      "** HR Too Low",
      "** HR Too Low",
      "*** Asystole",
    ]);
  });

  it("D3-ALM-097 AP17 OQ-2210 while paused the physiological area shows Alarm Pause <n> min without a box: 2 at 120 000 and 60 001 ms remaining, 1 at 60 000 and 1 ms", () => {
    const rig = running();
    const shown = (remainingMs: number): AlarmTopRow =>
      alarmTopRowOf(
        rig.snapshot(),
        presentationWith([entry()], {
          state: "paused",
          pause: { running: true, remainingMs },
        }),
        0,
        EN,
      );
    expect([120_000, 60_001, 60_000, 1].map((ms) => shown(ms).phys?.text)).toEqual([
      "Alarm Pause 2 min",
      "Alarm Pause 2 min",
      "Alarm Pause 1 min",
      "Alarm Pause 1 min",
    ]);
    expect(shown(90_000).phys?.look).toBe("plain");
    expect(shown(90_000).symbol).toBe("alarmPause");
  });

  it("D3-ALM-098 D3-ALM-100 while alarms are off the physiological area shows Alarm Off without a box and the alarm off symbol", () => {
    const rig = running();
    const top = alarmTopRowOf(rig.snapshot(), presentationWith([], { state: "off" }), 0, EN);
    expect(top.phys).toEqual({ text: "Alarm Off", look: "plain", level: "low" });
    expect(top.symbol).toBe("alarmOff");
  });

  it("D3-ALM-099 in AED mode the physiological area is empty and the technical area shows the presented technical alarms", () => {
    const rig = running();
    const top = alarmTopRowOf(
      rig.snapshot(),
      presentationWith(
        [
          entry({ inPhysArea: false, presented: false }),
          entry({ id: "ecgNoise", messageKey: "ecgNoise", kind: "tech", priority: "low" }),
        ],
        { state: "aed" },
      ),
      0,
      EN,
    );
    expect(top.phys).toBeUndefined();
    expect(top.tech?.text).toBe("ECG Noise");
    expect(top.symbol).toBeUndefined();
  });

  it("D3-ALM-100 D3-ALM-101 D3-MSG-016 no area text and no symbol while the main screen does not show: starting and off", () => {
    const rig = createRig();
    rigs.push(rig);
    const presentation = presentationWith([entry()], { state: "off" });
    expect(alarmTopRowOf(rig.snapshot(), presentation, 0, EN)).toMatchObject({
      phys: undefined,
      tech: undefined,
    });
  });
});
