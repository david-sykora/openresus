import { describe, expect, it } from "vitest";

import {
  ALARM_NUMERIC_FLASH_OFF_MS,
  ALARM_NUMERIC_FLASH_ON_MS,
  flashingOf,
  isFlashHidden,
  nextFlashEdgeMs,
} from "./alarm-flash.js";
import { entry, presentationWith } from "./alarm-signals.test-support.js";

import type { FlashingNumeric } from "./alarm-flash.js";
import type { PresentedAlarm } from "./alarm-presentation.js";

const flashing = (...alarms: Partial<PresentedAlarm>[]): readonly FlashingNumeric[] =>
  flashingOf(presentationWith(alarms.map((alarm) => entry(alarm))));

describe("MonitorD3 flashing numerics: targets and phases", () => {
  it("D3-ALM-105 OQ-2208 a numeric flashes 500 ms drawn and 500 ms not drawn from activeSinceMs: hidden at 500 and 1500, drawn at 0, 499, 999, 1000", () => {
    expect([ALARM_NUMERIC_FLASH_ON_MS, ALARM_NUMERIC_FLASH_OFF_MS]).toEqual([500, 500]);
    const [item] = flashing({ activeSinceMs: 2000 });
    expect(item).toBeDefined();
    const hidden = (ms: number): boolean | undefined => item && isFlashHidden(item, ms);
    expect([2000, 2499, 2500, 2999, 3000, 3499, 3500].map(hidden)).toEqual([
      false,
      false,
      true,
      true,
      false,
      false,
      true,
    ]);
    expect(hidden(1000)).toBe(false);
  });

  it("D3-ALM-105 D3-ALM-106 a limit alarm flashes the numeric of its row and its violated limit: the side comes from the alarm", () => {
    expect(flashing({ id: "hrTooHigh", row: "hr" })).toEqual([
      { target: "hr", side: "high", sinceMs: 1000 },
    ]);
    expect(flashing({ id: "nibpDiaTooLow", row: "nibpDia" })).toEqual([
      { target: "nibpDia", side: "low", sinceMs: 1000 },
    ]);
    expect(flashing({ id: "fico2TooHigh", row: "fico2" })[0]?.side).toBe("high");
  });

  it("D3-ALM-105 an alarm acknowledged by Alarm Reset keeps flashing", () => {
    expect(flashing({ status: "acknowledged", ackMark: true })).toHaveLength(1);
  });

  it("D3-ALM-107 OQ-2208 SpO2 Desat flashes the SpO2 numeric and CO2 Apnea the awRR value, both without a limit; derived alarms, No Pulse and technical alarms flash nothing", () => {
    expect(flashing({ id: "spo2Desat", row: undefined, priority: "high" })).toEqual([
      { target: "spo2", side: undefined, sinceMs: 1000 },
    ]);
    expect(flashing({ id: "co2Apnea", row: undefined })).toEqual([
      { target: "awrr", side: undefined, sinceMs: 1000 },
    ]);
    for (const id of ["asystole", "vTach", "extremeTachy", "noPulse"] as const) {
      expect(flashing({ id, row: undefined }), id).toEqual([]);
    }
    expect(flashing({ id: "spo2SensorOff", kind: "tech", row: undefined })).toEqual([]);
  });

  it("D3-ALM-108 a latched alarm and an alarm that is not presented (paused, off, AED) do not flash", () => {
    expect(flashing({ status: "latched" })).toEqual([]);
    expect(flashing({ presented: false })).toEqual([]);
  });

  it("D3-ALM-105 the next flash edge is the end of the phase of the nearest flashing numeric, and none without one", () => {
    const items = flashing(
      { activeSinceMs: 1000 },
      { id: "spo2TooLow", row: "spo2", activeSinceMs: 1250 },
    );
    expect([1000, 1249, 1250, 1499, 1500].map((ms) => nextFlashEdgeMs(items, ms))).toEqual([
      1250, 1250, 1500, 1500, 1750,
    ]);
    expect(nextFlashEdgeMs([], 5000)).toBeUndefined();
  });
});
