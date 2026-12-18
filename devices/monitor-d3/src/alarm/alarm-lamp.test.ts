import { describe, expect, it } from "vitest";

import {
  FRESH_ALARM_SIGNALS,
  hasLampShare,
  lampAt,
  lampLevelOf,
  nextBlinkEdgeMs,
  nextLampEdgeMs,
  signalsMemoryAfter,
} from "./alarm-lamp.js";
import { ALARM_REMINDER_PERIOD_MS, nextReminderMs, reminderTriggersAt } from "./alarm-reminder.js";
import { entry, presentationWith } from "./alarm-signals.test-support.js";

import type { AlarmLevel } from "./alarm-catalogue.js";
import type { PresentedAlarm } from "./alarm-presentation.js";

describe("MonitorD3 alarm lamp: level, shares and phases", () => {
  it("D3-ALM-110 D3-ALM-008 the lamp shows the highest level among the alarms with a lamp share: high, medium, low; unlit without one", () => {
    const level = (...alarms: Partial<PresentedAlarm>[]): AlarmLevel | undefined =>
      lampLevelOf(presentationWith(alarms.map((alarm) => entry(alarm))));
    expect(level()).toBeUndefined();
    expect(level({ priority: "low" })).toBe("low");
    expect(level({ priority: "low" }, { priority: "medium" })).toBe("medium");
    expect(level({ priority: "medium" }, { priority: "high" }, { priority: "low" })).toBe("high");
  });

  it("D3-ALM-112 lamp shares: a presented alarm that is not a prompt has one; a cleared class B prompt, an alarm that is not presented (paused physiological, depleted battery in AED mode) none", () => {
    expect(hasLampShare(entry())).toBe(true);
    expect(hasLampShare(entry({ status: "acknowledged", ackMark: true }))).toBe(true);
    expect(hasLampShare(entry({ status: "latched" }))).toBe(true);
    expect(hasLampShare(entry({ kind: "tech", alarmClass: "B", prompt: true }))).toBe(false);
    expect(hasLampShare(entry({ presented: false }))).toBe(false);
    expect(
      lampLevelOf(presentationWith([entry({ priority: "high", presented: false })])),
    ).toBeUndefined();
  });

  it("D3-ALM-111 OQ-2207 high flashes red 250 ms on and 250 ms off from the time the lamp took the level: 0, 249, 250, 499, 500 ms", () => {
    const memory = { level: "high", sinceMs: 1000 } as const;
    expect(
      [1000, 1249, 1250, 1499, 1500, 1749, 1750].map((ms) => lampAt(memory, ms).colour),
    ).toEqual(["red", "red", "none", "none", "red", "red", "none"]);
    expect(lampAt(memory, 1300).flashing).toBe(true);
  });

  it("D3-ALM-111 OQ-2207 medium flashes yellow 800 ms on and 800 ms off: 0, 799, 800, 1599, 1600 ms", () => {
    const memory = { level: "medium", sinceMs: 0 } as const;
    expect([0, 799, 800, 1599, 1600].map((ms) => lampAt(memory, ms).colour)).toEqual([
      "yellow",
      "yellow",
      "none",
      "none",
      "yellow",
    ]);
  });

  it("D3-ALM-110 low is steady yellow, an unlit lamp is none and does not flash", () => {
    expect([0, 799, 800, 5000].map((ms) => lampAt({ level: "low", sinceMs: 0 }, ms))).toEqual(
      Array.from({ length: 4 }, () => ({ colour: "yellow", flashing: false })),
    );
    expect(lampAt({ level: undefined, sinceMs: 0 }, 100)).toEqual({
      colour: "none",
      flashing: false,
    });
  });

  it("D3-ALM-111 the next lamp edge is a phase end: 250 ms for high, 800 ms for medium, none for low and unlit", () => {
    expect(
      [1000, 1249, 1250].map((ms) => nextLampEdgeMs({ level: "high", sinceMs: 1000 }, ms)),
    ).toEqual([1250, 1250, 1500]);
    expect(nextLampEdgeMs({ level: "medium", sinceMs: 0 }, 799)).toBe(800);
    expect(nextLampEdgeMs({ level: "medium", sinceMs: 500 }, 100)).toBe(500);
    expect(nextLampEdgeMs({ level: "low", sinceMs: 0 }, 100)).toBeUndefined();
    expect(nextLampEdgeMs({ level: undefined, sinceMs: 0 }, 100)).toBeUndefined();
  });

  it("D3-ALM-111 a blink with unequal on and off times has its edges at the end of the on phase and at the start of the next cycle", () => {
    const edges = [0, 99, 100, 399, 400, 499, 500, 899, 900].map((ms) =>
      nextBlinkEdgeMs(100, 300, 0, ms),
    );
    expect(edges).toEqual([100, 100, 400, 400, 500, 500, 800, 900, 1200]);
    expect(nextBlinkEdgeMs(300, 100, 1000, 1299)).toBe(1300);
    expect(nextBlinkEdgeMs(300, 100, 1000, 1300)).toBe(1400);
    expect(nextBlinkEdgeMs(300, 100, 1000, 1400)).toBe(1700);
  });

  it("D3-ALM-111 the memory keeps its object while nothing changes; a new level or state takes the time of the event, a level that stays keeps its phase", () => {
    const high = presentationWith([entry({ priority: "high" })]);
    const first = signalsMemoryAfter(FRESH_ALARM_SIGNALS, high, true, 5000);
    expect(first).toEqual({
      lamp: { level: "high", sinceMs: 5000 },
      state: { name: "normal", sinceMs: 5000 },
    });
    expect(signalsMemoryAfter(first, high, true, 9000)).toBe(first);
    const medium = presentationWith([entry({ priority: "medium" })], { state: "audioOff" });
    expect(signalsMemoryAfter(first, medium, true, 9000)).toEqual({
      lamp: { level: "medium", sinceMs: 9000 },
      state: { name: "audioOff", sinceMs: 9000 },
    });
    const sameLevel = presentationWith([entry({ priority: "high" })], { state: "paused" });
    expect(signalsMemoryAfter(first, sameLevel, true, 9000).lamp).toBe(first.lamp);
    expect(signalsMemoryAfter(first, high, false, 9000)).toEqual({
      lamp: { level: "high", sinceMs: 5000 },
      state: { name: undefined, sinceMs: 9000 },
    });
  });
});

describe("MonitorD3 alarm reminder schedule", () => {
  const state = { name: "audioOff", sinceMs: 10_000 } as const;

  it("D3-ALM-127 AP18 the first reminder is due 60 s after the state began (59 999, 60 000 ms), then one every 60 s", () => {
    expect(ALARM_REMINDER_PERIOD_MS).toBe(60_000);
    expect(
      [10_000, 69_999, 70_000, 129_999, 130_000].map((ms) => reminderTriggersAt(state, true, ms)),
    ).toEqual([0, 0, 1, 1, 2]);
    expect(nextReminderMs(state, true, 69_999)).toBe(70_000);
    expect(nextReminderMs(state, true, 70_000)).toBe(130_000);
  });

  it("D3-ALM-127 AP18 OQ-2227 only in alarm off and audio off and only with alarms.reminderTone: none while paused, in AED mode, normal, or with the setting off", () => {
    for (const name of ["paused", "aed", "normal", undefined] as const) {
      expect(reminderTriggersAt({ name, sinceMs: 0 }, true, 500_000), String(name)).toBe(0);
      expect(nextReminderMs({ name, sinceMs: 0 }, true, 0), String(name)).toBeUndefined();
    }
    expect(reminderTriggersAt({ name: "off", sinceMs: 0 }, true, 60_000)).toBe(1);
    expect(reminderTriggersAt(state, false, 500_000)).toBe(0);
    expect(nextReminderMs(state, false, 0)).toBeUndefined();
  });
});
