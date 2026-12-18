import { describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { limitSettingOf, withLimitSetting } from "./alarm-settings.js";
import { nextLimit, setLimit, stepLimit } from "./limit-editing.js";
import { LIMIT_FIELDS, rangeOf } from "./limit-ranges.js";

import type { LimitField } from "./alarm-settings.js";

/** The factory profile with one alarm set. */
function with1(
  field: LimitField,
  high: number | "off",
  low: number | "off",
): MonitorB8SetupProfile {
  return withLimitSetting(monitorB8FactoryProfile, field, { high, low });
}

/** The profile with the four coupled alarms wide open (every limit OFF), then one alarm set: the alarm is tried alone. */
function solo(field: LimitField, high: number | "off", low: number | "off"): MonitorB8SetupProfile {
  const open = { enabled: true, high: "off", low: "off" } as const;
  const wide = (["hr", "hrCritical", "spo2", "spo2Critical"] as const).reduce(
    (profile, name) => withLimitSetting(profile, name, open),
    monitorB8FactoryProfile,
  );
  return withLimitSetting(wide, field, { high, low });
}

describe("MonitorB8 limit editing: the step, the range and OFF (B8-ALM-186, OQ-1228, OQ-1229)", () => {
  it("B8-ALM-186 every parameter alarm: a high limit stops at the bottom of its range, steps up to the top, then shows OFF; OFF does nothing for the up arrow and goes back to the top for the down arrow", () => {
    for (const field of LIMIT_FIELDS) {
      const range = rangeOf(field);
      expect(nextLimit(field, "high", range.max, 1), `${field} top`).toBe("off");
      expect(nextLimit(field, "high", "off", 1), `${field} off up`).toBeUndefined();
      expect(nextLimit(field, "high", "off", -1), `${field} off down`).toBe(range.max);
      expect(nextLimit(field, "high", range.min, -1), `${field} bottom`).toBeUndefined();
      expect(nextLimit(field, "high", range.min, 1), `${field} step`).toBe(
        Number((range.min + range.step).toFixed(range.decimals)),
      );
    }
  });

  it("B8-ALM-186 every parameter alarm: a low limit stops at the top of its range, steps down to the bottom, then shows OFF; OFF does nothing for the down arrow and goes back to the bottom for the up arrow", () => {
    for (const field of LIMIT_FIELDS) {
      const range = rangeOf(field);
      expect(nextLimit(field, "low", range.min, -1), `${field} bottom`).toBe("off");
      expect(nextLimit(field, "low", "off", -1), `${field} off down`).toBeUndefined();
      expect(nextLimit(field, "low", "off", 1), `${field} off up`).toBe(range.min);
      expect(nextLimit(field, "low", range.max, 1), `${field} top`).toBeUndefined();
      expect(nextLimit(field, "low", range.max, -1), `${field} step`).toBe(
        Number((range.max - range.step).toFixed(range.decimals)),
      );
    }
  });

  it("B8-ALM-186 the arrows move the limit one step: HR high 150 to 155 and 145, T1 high 39.0 to 39.1 and 38.9, SpO2 low 90 to 91 and 89", () => {
    const up = stepLimit(monitorB8FactoryProfile, "hr", "high", 1);
    const down = stepLimit(monitorB8FactoryProfile, "hr", "high", -1);
    expect([up.alarms.hr.high, down.alarms.hr.high]).toEqual([155, 145]);
    expect(stepLimit(monitorB8FactoryProfile, "t1", "high", 1).alarms.t1.high).toBe(39.1);
    expect(stepLimit(monitorB8FactoryProfile, "t1", "high", -1).alarms.t1.high).toBe(38.9);
    expect(stepLimit(monitorB8FactoryProfile, "spo2", "low", 1).alarms.spo2.low).toBe(91);
    expect(stepLimit(monitorB8FactoryProfile, "spo2", "low", -1).alarms.spo2.low).toBe(89);
  });

  it("B8-ALM-186 the factory SpO2 high limit is OFF: the up arrow does nothing, the down arrow gives 100 and 99 follows", () => {
    expect(monitorB8FactoryProfile.alarms.spo2.high).toBe("off");
    expect(stepLimit(monitorB8FactoryProfile, "spo2", "high", 1)).toBe(monitorB8FactoryProfile);
    const hundred = stepLimit(monitorB8FactoryProfile, "spo2", "high", -1);
    expect(hundred.alarms.spo2.high).toBe(100);
    expect(stepLimit(hundred, "spo2", "high", -1).alarms.spo2.high).toBe(99);
    expect(stepLimit(hundred, "spo2", "high", 1).alarms.spo2.high).toBe("off");
  });

  it("B8-ALM-186 a step that changes nothing returns the settings themselves, and the on/off state and the other limits stay", () => {
    expect(stepLimit(solo("hr", 240, 30), "hr", "low", -1).alarms.hr.low).toBe("off");
    const top = stepLimit(solo("hr", 240, 30), "hr", "high", 1);
    expect(top.alarms.hr).toEqual({ enabled: true, high: "off", low: 30 });
    expect(top.alarms.nibpSys).toEqual(monitorB8FactoryProfile.alarms.nibpSys);
    const off = withLimitSetting(monitorB8FactoryProfile, "hr", { enabled: false });
    expect(stepLimit(off, "hr", "high", 1).alarms.hr).toEqual({
      enabled: false,
      high: 155,
      low: 50,
    });
  });
});

describe("MonitorB8 limit editing: a low limit stays below its high limit (B8-ALM-186)", () => {
  it("B8-ALM-186 the low limit stops one step below the high limit and the crossing arrow does nothing, for the low and for the high limit", () => {
    for (const field of LIMIT_FIELDS) {
      const range = rangeOf(field);
      const at = (value: number, offset: number): number =>
        Number((value + offset * range.step).toFixed(range.decimals));
      const close = solo(field, at(range.min, 2), at(range.min, 1));
      expect(stepLimit(close, field, "low", 1), `${field} low up`).toBe(close);
      expect(stepLimit(close, field, "high", -1), `${field} high down`).toBe(close);
      const apart = solo(field, at(range.min, 3), at(range.min, 1));
      expect(limitSettingOf(stepLimit(apart, field, "low", 1), field).low).toBe(at(range.min, 2));
      expect(limitSettingOf(stepLimit(apart, field, "high", -1), field).high).toBe(
        at(range.min, 2),
      );
    }
  });

  it("B8-ALM-186 an OFF limit does not hold the other limit: a high limit that is OFF lets the low limit go to the top of the range", () => {
    const open = solo("hr", "off", 235);
    expect(stepLimit(open, "hr", "low", 1).alarms.hr.low).toBe(240);
    expect(setLimit(open, "hr", "high", 235)).toBe(open);
    expect(setLimit(open, "hr", "high", 240).alarms.hr.high).toBe(240);
    const lowOff = solo("hr", 35, "off");
    expect(stepLimit(lowOff, "hr", "high", -1).alarms.hr.high).toBe(30);
  });
});

describe("MonitorB8 limit editing: a critical limit stays outside its basic limit (B8-ALM-187)", () => {
  const critical = (
    basic: [number | "off", number | "off"],
    crit: [number | "off", number | "off"],
  ): MonitorB8SetupProfile =>
    withLimitSetting(with1("hr", basic[0], basic[1]), "hrCritical", {
      high: crit[0],
      low: crit[1],
    });

  it("B8-ALM-187 moving a critical limit inside the basic limit moves the basic limit with it, on both sides", () => {
    const profile = critical([150, 50], [155, 45]);
    const high = stepLimit(profile, "hrCritical", "high", -1);
    expect([high.alarms.hrCritical.high, high.alarms.hr.high]).toEqual([150, 150]);
    const inside = stepLimit(high, "hrCritical", "high", -1);
    expect([inside.alarms.hrCritical.high, inside.alarms.hr.high]).toEqual([145, 145]);
    const low = stepLimit(critical([150, 50], [180, 50]), "hrCritical", "low", 1);
    expect([low.alarms.hrCritical.low, low.alarms.hr.low]).toEqual([55, 55]);
  });

  it("B8-ALM-187 OQ-1486 a basic limit cannot be moved beyond its critical limit, OFF included, while the critical limit is a number", () => {
    const profile = critical([150, 50], [150, 50]);
    expect(stepLimit(profile, "hr", "high", 1)).toBe(profile);
    expect(stepLimit(profile, "hr", "low", -1)).toBe(profile);
    const high = critical([180, 50], [180, 50]);
    expect(setLimit(high, "hr", "high", "off")).toBe(high);
    expect(stepLimit(high, "hr", "high", -1).alarms.hr.high).toBe(175);
    const low = critical([150, 40], [180, 40]);
    expect(setLimit(low, "hr", "low", "off")).toBe(low);
  });

  it("B8-ALM-187 OQ-1486 a critical limit that is OFF holds nothing, and a basic limit that is OFF is not pushed", () => {
    const off = critical([150, 50], ["off", "off"]);
    expect(stepLimit(off, "hr", "high", 1).alarms.hr.high).toBe(155);
    expect(setLimit(off, "hr", "high", "off").alarms.hr.high).toBe("off");
    const basicOff = critical(["off", "off"], [180, 40]);
    const pushed = stepLimit(basicOff, "hrCritical", "high", -1);
    expect([pushed.alarms.hrCritical.high, pushed.alarms.hr.high]).toEqual([175, "off"]);
  });

  it("B8-ALM-187 OQ-1486 a push that would put the basic limits out of order does nothing", () => {
    const profile = critical([60, 58], [65, 40]);
    const pushed = stepLimit(profile, "hrCritical", "high", -1);
    expect([pushed.alarms.hrCritical.high, pushed.alarms.hr.high]).toEqual([60, 60]);
    expect(stepLimit(pushed, "hrCritical", "high", -1)).toBe(pushed);
  });

  it("B8-ALM-187 SpO2 has a critical alarm too, and the alarms without one (PR, NIBP, EtCO2, RR, T1) are not coupled", () => {
    const spo2 = withLimitSetting(monitorB8FactoryProfile, "spo2Critical", { low: 90 });
    expect(stepLimit(spo2, "spo2", "low", -1)).toBe(spo2);
    const pushed = stepLimit(spo2, "spo2Critical", "low", 1);
    expect([pushed.alarms.spo2Critical.low, pushed.alarms.spo2.low]).toEqual([91, 91]);
    const free = stepLimit(monitorB8FactoryProfile, "nibpSys", "high", 1);
    expect(free.alarms.nibpSys.high).toBe(185);
    expect(free.alarms.nibpMean).toEqual(monitorB8FactoryProfile.alarms.nibpMean);
  });
});
