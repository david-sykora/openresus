import { describe, expect, it } from "vitest";

import { NO_AUDIO_PAUSE } from "@openresus/device-sdk/alarms";

import {
  INITIAL_ALARM_STATE,
  alarmStateAfter,
  arePhysiologicalAlarmsPresented,
  isAlarmResetOffered,
} from "./alarm-state.js";

import type {
  AlarmModeName,
  AlarmStateName,
  AlarmStateSlice,
  AlarmStateTrigger,
} from "./alarm-state.js";

const NAMES: readonly AlarmStateName[] = ["normal", "audioOff", "paused", "off", "aed"];
const MODES: readonly AlarmModeName[] = ["monitor", "manual", "aed", "pacer"];

/** A slice with no pause. */
function sliceOf(name: AlarmStateName): AlarmStateSlice {
  return { name, pause: NO_AUDIO_PAUSE };
}

/** The name after a trigger from a state in a mode. */
function after(
  name: AlarmStateName,
  trigger: AlarmStateTrigger,
  mode: AlarmModeName,
): AlarmStateName {
  return alarmStateAfter(sliceOf(name), trigger, mode).name;
}

describe("MonitorD3 alarm state", () => {
  it("D3-ALM-130 a new mission starts in the state normal", () => {
    expect(INITIAL_ALARM_STATE).toEqual({ name: "normal", pause: NO_AUDIO_PAUSE });
  });

  it.each([
    ["monitor", "normal"],
    ["pacer", "normal"],
    ["manual", "off"],
    ["aed", "aed"],
  ] as const)(
    "D3-ALM-130 AP01 to AP03: the lamp test ends in %s mode in the state %s",
    (mode, expected) => {
      NAMES.forEach((name) => {
        expect(after(name, "lampTest.end", mode)).toBe(expected);
      });
    },
  );

  it("D3-ALM-137 AP08, AP11: mode.manual gives off from every state in every mode argument", () => {
    NAMES.forEach((name) => {
      MODES.forEach((mode) => {
        expect(after(name, "mode.manual", mode)).toBe("off");
      });
    });
  });

  it("D3-ALM-138 AP09: mode.aed gives aed from every state", () => {
    NAMES.forEach((name) => {
      expect(after(name, "mode.aed", "aed")).toBe("aed");
    });
  });

  it.each(["mode.monitor", "mode.pacer"] as const)(
    "D3-ALM-139 D3-ALM-140 D3-ALM-141 AP07, AP10, AP13, AP16: %s gives normal from off, aed, audioOff and normal and keeps paused",
    (trigger) => {
      const mode = trigger === "mode.monitor" ? "monitor" : "pacer";
      expect(after("off", trigger, mode)).toBe("normal");
      expect(after("aed", trigger, mode)).toBe("normal");
      expect(after("audioOff", trigger, mode)).toBe("normal");
      expect(after("normal", trigger, mode)).toBe("normal");
      expect(after("paused", trigger, mode)).toBe("paused");
    },
  );

  it("D3-ALM-139 AP07, AP12: sync.entered gives normal from off and paused and keeps the others", () => {
    expect(after("off", "sync.entered", "manual")).toBe("normal");
    expect(after("paused", "sync.entered", "manual")).toBe("normal");
    expect(after("normal", "sync.entered", "manual")).toBe("normal");
    expect(after("audioOff", "sync.entered", "manual")).toBe("audioOff");
    expect(after("aed", "sync.entered", "manual")).toBe("aed");
  });

  it("D3-ALM-137 AP08: sync.exited gives off from normal, audioOff and paused and keeps off and aed", () => {
    expect(after("normal", "sync.exited", "manual")).toBe("off");
    expect(after("audioOff", "sync.exited", "manual")).toBe("off");
    expect(after("paused", "sync.exited", "manual")).toBe("off");
    expect(after("off", "sync.exited", "manual")).toBe("off");
    expect(after("aed", "sync.exited", "manual")).toBe("aed");
  });

  it("D3-ALM-137 a trigger that keeps the name returns the same slice", () => {
    const slice = sliceOf("off");
    expect(alarmStateAfter(slice, "mode.manual", "manual")).toBe(slice);
  });

  it("D3-ALM-160 OQ-2213: Alarm Reset is offered in normal and audioOff outside AED mode", () => {
    NAMES.forEach((name) => {
      MODES.forEach((mode) => {
        const expected = (name === "normal" || name === "audioOff") && mode !== "aed";
        expect(isAlarmResetOffered(sliceOf(name), mode)).toBe(expected);
      });
    });
  });

  it("D3-ALM-131 D3-ALM-133 D3-ALM-136 D3-ALM-138: physiological alarms are presented in normal and audioOff only", () => {
    NAMES.forEach((name) => {
      expect(arePhysiologicalAlarmsPresented(sliceOf(name))).toBe(
        name === "normal" || name === "audioOff",
      );
    });
  });
});
