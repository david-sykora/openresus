import { describe, expect, it } from "vitest";

import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { limitSettingOf, withLimitSetting } from "./alarm-settings.js";
import { applyAutoLimits } from "./auto-limits.js";
import { NO_DISPLAYED_VALUES } from "./displayed-values.js";

import type { LimitField } from "./alarm-settings.js";
import type { DisplayedValues } from "./displayed-values.js";

/** The patient of these tests: HR 80, SpO2 97, NIBP 120/80 (93), EtCO2 38, RR 16, T1 37.0, PR 70. */
const PATIENT: DisplayedValues = {
  hr: 80,
  pr: 70,
  spo2: 97,
  nibpSys: 120,
  nibpDia: 80,
  nibpMean: 93,
  etco2: 38,
  rr: 16,
  t1: 37,
};

function limits(settings: MonitorB8SetupProfile, field: LimitField): readonly [unknown, unknown] {
  const { high, low } = limitSettingOf(settings, field);
  return [high, low];
}

/** The factory profile with every alarm on and every limit a number, so that every formula applies. */
function numeric(): MonitorB8SetupProfile {
  return withLimitSetting(
    withLimitSetting(
      withLimitSetting(monitorB8FactoryProfile, "spo2", { high: 100 }),
      "spo2Critical",
      { high: 100 },
    ),
    "prSpo2",
    { enabled: true },
  );
}

describe("MonitorB8 Auto Limits: the formulas of B8-ALM-191 with the rounding of B8-ALM-192", () => {
  it("B8-ALM-190 B8-ALM-191 B8-ALM-192 OQ-1254 a patient with HR 80, SpO2 97 and NIBP 120/80 gets HR 100/60, critical HR 115/45, SpO2 OFF/92, critical SpO2 OFF/82, NIBP Sys 160/80, Dia 110/50, Mean 125/60, EtCO2 46/30, RR 22/10 and T1 38.0/36.0; PR (off) stays", () => {
    const result = applyAutoLimits(monitorB8FactoryProfile, PATIENT);
    expect(limits(result, "hr")).toEqual([100, 60]);
    expect(limits(result, "hrCritical")).toEqual([115, 45]);
    expect(limits(result, "spo2")).toEqual(["off", 92]);
    expect(limits(result, "spo2Critical")).toEqual(["off", 82]);
    expect(limits(result, "nibpSys")).toEqual([160, 80]);
    expect(limits(result, "nibpDia")).toEqual([110, 50]);
    expect(limits(result, "nibpMean")).toEqual([125, 60]);
    expect(limits(result, "etco2")).toEqual([46, 30]);
    expect(limits(result, "rrCo2")).toEqual([22, 10]);
    expect(limits(result, "t1")).toEqual([38, 36]);
    expect(limitSettingOf(result, "prSpo2")).toEqual(monitorB8FactoryProfile.alarms.prSpo2);
  });

  it("B8-ALM-191 B8-ALM-192 a numeric SpO2 high limit of 97 + 5 = 102 is clamped to 100 and the critical one of 112 too; the low limits are 92 and 82", () => {
    const result = applyAutoLimits(numeric(), PATIENT);
    expect(limits(result, "spo2")).toEqual([100, 92]);
    expect(limits(result, "spo2Critical")).toEqual([100, 82]);
  });

  it("B8-ALM-191 a PR alarm that is on takes the PR formula: PR 70 gives 90 (87.5) and 55 (52.5), each rounded half up to the step 5", () => {
    const result = applyAutoLimits(numeric(), PATIENT);
    expect(limits(result, "prSpo2")).toEqual([90, 55]);
  });

  it("B8-ALM-191 B8-ALM-192 each formula with a value that needs rounding: HR 83 gives 105 (103.75) and 60 (62.25); NIBP Mean 93 gives 125 (126.25) and 60 (59.75); T1 36.8 gives 37.8 and 35.8; RR 15 gives 20.75 -> 21 and 9.25 -> 9; EtCO2 41 gives 49 and 33", () => {
    const hr = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 83 });
    expect(limits(hr, "hr")).toEqual([105, 60]);
    expect(limits(hr, "hrCritical")).toEqual([120, 45]);
    const t1 = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, t1: 36.8 });
    expect(limits(t1, "t1")).toEqual([37.8, 35.8]);
    const rr = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, rr: 15 });
    expect(limits(rr, "rrCo2")).toEqual([21, 9]);
    const etco2 = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, etco2: 41 });
    expect(limits(etco2, "etco2")).toEqual([49, 33]);
  });

  it("B8-ALM-192 a result is clamped to the range at both ends: HR 10 gives 30 and 35, HR 230 gives 240 and a low of 175, NIBP 250 gives 250 and 180, T1 25.0 gives 26.0 and 25.0", () => {
    const low = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 10 });
    expect(limits(low, "hr")).toEqual([35, 30]);
    const high = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 230 });
    expect(limits(high, "hr")).toEqual([240, 175]);
    const nibp = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, nibpSys: 250 });
    expect(limits(nibp, "nibpSys")).toEqual([250, 180]);
    const t1 = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, t1: 25 });
    expect(limits(t1, "t1")).toEqual([26, 25]);
  });

  it("B8-ALM-192 B8-ALM-187 a critical limit that would fall inside its basic limit moves the basic limit: the critical high of 240 (clamped) and the basic one of 240 stay equal, never in conflict", () => {
    const result = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 200 });
    expect(limits(result, "hr")).toEqual([240, 150]);
    expect(limits(result, "hrCritical")).toEqual([240, 115]);
    const lowSide = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 30 });
    expect(limits(lowSide, "hr")).toEqual([40, 30]);
    expect(limits(lowSide, "hrCritical")).toEqual([45, 30]);
  });

  it("B8-ALM-192 B8-ALM-187 OQ-1485 a critical alarm that is off keeps its old limits, and a basic limit is pulled to its critical limit when the old critical one lies inside the new basic one", () => {
    const off = withLimitSetting(
      withLimitSetting(monitorB8FactoryProfile, "hrCritical", { enabled: false, high: 120 }),
      "hr",
      { high: 110 },
    );
    const result = applyAutoLimits(off, { ...NO_DISPLAYED_VALUES, hr: 100 });
    expect(limitSettingOf(result, "hrCritical")).toEqual({ enabled: false, high: 120, low: 40 });
    expect(limits(result, "hr")).toEqual([120, 75]);
  });

  it("B8-ALM-192 OQ-1485 both limits clamped to the same end of the range keep the low limit below the high limit: SpO2 30 gives 35 and 30; EtCO2 1 gives 9 and 1; RR 60 gives 60 and 43", () => {
    const spo2 = applyAutoLimits(numeric(), { ...NO_DISPLAYED_VALUES, spo2: 30 });
    expect(limits(spo2, "spo2")).toEqual([35, 30]);
    const etco2 = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, etco2: 1 });
    expect(limits(etco2, "etco2")).toEqual([9, 1]);
    const rr = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, rr: 60 });
    expect(limits(rr, "rrCo2")).toEqual([60, 43]);
    const rate = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 10 });
    expect(limitSettingOf(rate, "hr").low).toBe(30);
  });

  it("B8-ALM-190 OQ-1485 an alarm that is off, or that has no displayed value, keeps its limits; a limit that is OFF stays OFF while the other one is set", () => {
    const off = withLimitSetting(monitorB8FactoryProfile, "t1", { enabled: false });
    const result = applyAutoLimits(off, PATIENT);
    expect(limitSettingOf(result, "t1")).toEqual(limitSettingOf(off, "t1"));
    expect(applyAutoLimits(monitorB8FactoryProfile, NO_DISPLAYED_VALUES)).toBe(
      monitorB8FactoryProfile,
    );
    const partial = applyAutoLimits(monitorB8FactoryProfile, { ...NO_DISPLAYED_VALUES, hr: 80 });
    expect(limits(partial, "spo2")).toEqual(limits(monitorB8FactoryProfile, "spo2"));
    expect(limits(partial, "nibpSys")).toEqual([180, 80]);
    const lowOff = applyAutoLimits(
      withLimitSetting(monitorB8FactoryProfile, "etco2", { low: "off" }),
      PATIENT,
    );
    expect(limits(lowOff, "etco2")).toEqual([46, "off"]);
  });

  it("B8-ALM-190 the on/off states do not change, and neither do the priorities or the other settings", () => {
    const result = applyAutoLimits(monitorB8FactoryProfile, PATIENT);
    for (const field of ["hr", "spo2", "nibpSys", "etco2", "rrCo2", "t1", "prSpo2"] as const) {
      expect(limitSettingOf(result, field).enabled).toBe(
        limitSettingOf(monitorB8FactoryProfile, field).enabled,
      );
    }
    expect(result.alarms.priority).toEqual(monitorB8FactoryProfile.alarms.priority);
    expect(result.simulation).toEqual(monitorB8FactoryProfile.simulation);
  });
});
