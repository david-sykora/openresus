import { describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";

import { alarmSettingsOf, withLimitSetting, withPriority } from "./alarm-settings.js";

describe("MonitorB8 alarm settings in force", () => {
  it("B8-ALM-005 the alarm settings in force are the alarms group of the settings in force", () => {
    expect(alarmSettingsOf(monitorB8FactoryProfile)).toBe(monitorB8FactoryProfile.alarms);
  });

  it("B8-ALM-006 a limit setting changes one limit and keeps the other limits, the on/off state and the other alarms", () => {
    const changed = withLimitSetting(monitorB8FactoryProfile, "hr", { high: 120 });
    expect(changed.alarms.hr).toEqual({ enabled: true, high: 120, low: 50 });
    expect(changed.alarms.hrCritical).toEqual(monitorB8FactoryProfile.alarms.hrCritical);
    expect(changed.simulation).toEqual(monitorB8FactoryProfile.simulation);
  });

  it("B8-ALM-006 B8-ALM-004 the on/off state and a limit set to off are limit settings too", () => {
    const off = withLimitSetting(monitorB8FactoryProfile, "t1", { enabled: false, high: "off" });
    expect(off.alarms.t1).toEqual({ enabled: false, high: "off", low: 36 });
  });

  it("B8-ALM-006 a priority setting changes one priority field", () => {
    const changed = withPriority(monitorB8FactoryProfile, "tachy", "high");
    expect(changed.alarms.priority.tachy).toBe("high");
    expect(changed.alarms.priority.brady).toBe("medium");
  });

  it("B8-ALM-006 the update functions do not change their argument", () => {
    withLimitSetting(monitorB8FactoryProfile, "hr", { high: 120 });
    withPriority(monitorB8FactoryProfile, "tachy", "low");
    expect(monitorB8FactoryProfile.alarms.hr.high).toBe(150);
    expect(monitorB8FactoryProfile.alarms.priority.tachy).toBe("medium");
  });
});
