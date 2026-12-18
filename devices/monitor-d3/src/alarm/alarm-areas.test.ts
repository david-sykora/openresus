import { describe, expect, it } from "vitest";

import {
  ALARM_MESSAGE_CYCLE_MS,
  areaListOf,
  boxLevelOf,
  levelMarksOf,
  nextPauseTextEdgeMs,
  nextTurnMs,
  pauseMinutesOf,
  shownAlarmOf,
  statusSymbolOf,
} from "./alarm-areas.js";
import { entry, presentationWith } from "./alarm-signals.test-support.js";

import type { AlarmStatusKind } from "./alarm-areas.js";
import type { AlarmPresentation } from "./alarm-presentation.js";

describe("MonitorD3 alarm areas: lists, turns and status", () => {
  it("D3-ALM-090 D3-ALM-099 the physiological area lists the alarms in the physiological area, the technical area the presented technical and special alarms with a message; in AED mode none is in the physiological area", () => {
    const alarms = [
      entry({ id: "asystole", messageKey: "asystole", priority: "high" }),
      entry({ id: "hrTooLow", messageKey: "hrTooLow", inPhysArea: false }),
      entry({ id: "spo2SensorOff", messageKey: "spo2SensorOff", kind: "tech", priority: "low" }),
      entry({ id: "lowBattery", messageKey: "lowBattery", kind: "special", priority: "high" }),
      entry({ id: "batteryDepleted", messageKey: undefined, kind: "special" }),
      entry({ id: "noBattery", messageKey: "noBattery", kind: "tech", presented: false }),
    ];
    const presentation = presentationWith(alarms);
    expect(areaListOf(presentation, "phys").map((alarm) => alarm.id)).toEqual(["asystole"]);
    expect(areaListOf(presentation, "tech").map((alarm) => alarm.id)).toEqual([
      "spo2SensorOff",
      "lowBattery",
    ]);
    const aed = presentationWith(
      alarms.map((alarm) => ({ ...alarm, inPhysArea: false })),
      { state: "aed" },
    );
    expect(areaListOf(aed, "phys")).toEqual([]);
  });

  it("D3-ALM-091 OQ-2205 OQ-2482 several messages take turns, each 2000 ms in rank order: the turn edge is exact (1999 ms and 2000 ms), the list wraps, a message that ends leaves and a new one joins at its rank in that frame", () => {
    const list = [
      entry({ id: "asystole" }),
      entry({ id: "hrTooHigh" }),
      entry({ id: "spo2TooLow" }),
    ];
    expect(ALARM_MESSAGE_CYCLE_MS).toBe(2000);
    const shown = (ms: number): string | undefined => shownAlarmOf(list, ms)?.id;
    expect([0, 1999, 2000, 3999, 4000, 5999, 6000].map(shown)).toEqual([
      "asystole",
      "asystole",
      "hrTooHigh",
      "hrTooHigh",
      "spo2TooLow",
      "spo2TooLow",
      "asystole",
    ]);
    // The message shown at 2000 ms ends: the next one of the shortened list shows in that frame.
    expect(shownAlarmOf([list[0] ?? entry(), list[2] ?? entry()], 2000)?.id).toBe("spo2TooLow");
    expect(shownAlarmOf([], 5000)).toBeUndefined();
    expect(shownAlarmOf(list.slice(0, 1), 12_345)?.id).toBe("asystole");
  });

  it("D3-ALM-091 the next turn is the next multiple of 2000 ms, and none while the area has less than two messages", () => {
    const two = [entry(), entry({ id: "hrTooLow" })];
    expect([0, 1999, 2000, 2001].map((ms) => nextTurnMs(two, ms))).toEqual([
      2000, 2000, 4000, 4000,
    ]);
    expect(nextTurnMs(two.slice(0, 1), 100)).toBeUndefined();
    expect(nextTurnMs([], 100)).toBeUndefined();
  });

  it("D3-ALM-092 D3-ALM-093 the level marks and the box level: *** high, ** medium, * low; a special alarm shows the high fill", () => {
    expect(["high", "medium", "low"].map((level) => levelMarksOf(level as "high"))).toEqual([
      "***",
      "**",
      "*",
    ]);
    expect(boxLevelOf(entry({ kind: "special", priority: "low" }))).toBe("high");
    expect(boxLevelOf(entry({ kind: "tech", priority: "low" }))).toBe("low");
  });

  it("D3-ALM-097 AP17 OQ-2210 the pause text counts whole minutes rounded up: 2 from 120 000 to 60 001 ms remaining, 1 from 60 000 to 1 ms", () => {
    expect([120_000, 119_999, 60_001, 60_000, 59_999, 1, 0].map(pauseMinutesOf)).toEqual([
      2, 2, 2, 1, 1, 1, 1,
    ]);
    expect([900_000, 600_001, 600_000].map(pauseMinutesOf)).toEqual([15, 11, 10]);
  });

  it("D3-ALM-097 AP17 the pause text changes when the remaining time falls to a whole minute, and not otherwise", () => {
    const paused = (remainingMs: number): AlarmPresentation =>
      presentationWith([], {
        state: "paused",
        pause: { running: true, remainingMs },
      });
    expect(nextPauseTextEdgeMs(paused(120_000), 1000)).toBe(61_000);
    expect(nextPauseTextEdgeMs(paused(60_001), 5000)).toBe(5001);
    expect(nextPauseTextEdgeMs(paused(60_000), 5000)).toBeUndefined();
    expect(nextPauseTextEdgeMs(paused(300_000), 0)).toBe(60_000);
    expect(nextPauseTextEdgeMs(presentationWith([], { state: "normal" }), 0)).toBeUndefined();
  });

  it("D3-ALM-100 D3-ALM-101 D3-ALM-102 OQ-2228 the status symbol is the first of alarm off, alarm pause, audio off, alarm reset; empty without them, also in AED mode", () => {
    const symbol = (
      state: "normal" | "audioOff" | "paused" | "off" | "aed",
      resetPending = false,
    ): AlarmStatusKind | undefined => statusSymbolOf(presentationWith([], { state, resetPending }));
    expect(symbol("off", true)).toBe("alarmOff");
    expect(symbol("paused", true)).toBe("alarmPause");
    expect(symbol("audioOff", true)).toBe("audioOff");
    expect(symbol("audioOff")).toBe("audioOff");
    expect(symbol("normal", true)).toBe("alarmReset");
    expect(symbol("normal")).toBeUndefined();
    expect(symbol("aed")).toBeUndefined();
  });
});
