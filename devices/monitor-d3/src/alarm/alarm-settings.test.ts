import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { PARA_ROW_IDS } from "./alarm-catalogue.js";
import { FACTORY_ALARMS, activeIdsOf, evaluateAt, factsWith } from "./alarm-facts.test-support.js";
import {
  MAX_ALARM_VOLUME,
  minimumVolumeOf,
  restoredFromProfile,
  withDesatLimit,
  withEcgLeadOffLevel,
  withLimit,
  withRowEnabled,
  withRowLevel,
  withSpo2SensorOffLevel,
  withVolume,
} from "./alarm-settings-update.js";
import { OFFERED_LEVELS, categoryKeyOf, initialAlarmSettings, limitsOf } from "./alarm-settings.js";

import type { ParaRowId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings, ProfileAlarms } from "./alarm-settings.js";

/** The factory profile with changes in its group `alarms`. */
function profileAlarms(changes: Partial<ProfileAlarms>): ProfileAlarms {
  return { ...monitorD3FactoryProfile.alarms, ...changes };
}

const { alarms: PROFILE } = monitorD3FactoryProfile;

/** The rows of the factory profile by id. */
const PROFILE_ROWS: Readonly<Record<ParaRowId, ProfileAlarms[ParaRowId]>> = {
  hr: PROFILE.hr,
  pr: PROFILE.pr,
  spo2: PROFILE.spo2,
  nibpSys: PROFILE.nibpSys,
  nibpMean: PROFILE.nibpMean,
  nibpDia: PROFILE.nibpDia,
  etco2: PROFILE.etco2,
  fico2: PROFILE.fico2,
  awrr: PROFILE.awrr,
};

const FACTORY_TABLE = [
  ["D3-SET-200", "hr", true, "medium", { high: 120, low: 50 }, { high: 160, low: 75 }],
  ["D3-SET-201", "pr", false, "medium", { high: 120, low: 50 }, { high: 160, low: 75 }],
  ["D3-SET-202", "spo2", true, "medium", { high: 100, low: 90 }, { high: 100, low: 90 }],
  ["D3-SET-204", "nibpSys", true, "medium", { high: 160, low: 90 }, { high: 120, low: 70 }],
  ["D3-SET-205", "nibpMean", true, "medium", { high: 110, low: 60 }, { high: 90, low: 50 }],
  ["D3-SET-206", "nibpDia", true, "medium", { high: 90, low: 50 }, { high: 70, low: 40 }],
  ["D3-SET-207", "etco2", true, "medium", { high: 50, low: 25 }, { high: 50, low: 25 }],
  ["D3-SET-208", "fico2", true, "medium", { high: 4, low: undefined }, { high: 4, low: undefined }],
  ["D3-SET-209", "awrr", true, "medium", { high: 30, low: 8 }, { high: 30, low: 8 }],
] as const;

describe("MonitorD3 alarm settings in force: the profile at every switch-on", () => {
  it.each(FACTORY_TABLE)(
    "%s the row %s is taken from the factory profile: on %s, level %s, limits of both categories",
    (_id, row, enabled, level, adu, ped) => {
      const settings = initialAlarmSettings(monitorD3FactoryProfile.alarms);
      expect(entryOf(settings.rows, row)).toEqual({ enabled, level, adu, ped });
    },
  );

  it("D3-SET-203 the desaturation limit of both categories is 80 %", () => {
    expect(FACTORY_ALARMS.spo2Desat).toEqual({ adu: 80, ped: 80 });
  });

  it("D3-SET-211 D3-SET-212 D3-SET-213 D3-SET-214 D3-SET-215 D3-SET-216 D3-SET-217 D3-SET-218 D3-SET-219 D3-SET-220 D3-SET-221 D3-SET-222 the single fields are read with their factory value", () => {
    expect(FACTORY_ALARMS).toMatchObject({
      pauseTime: 2,
      audioOff: "disabled",
      volume: 2,
      reminderTone: false,
      reminderVolume: "medium",
      latching: false,
      showLimits: true,
      ecgLeadOffLevel: "low",
      spo2SensorOffLevel: "low",
      toneIntervalHighS: 10,
      toneIntervalMediumS: 20,
      toneIntervalLowS: 20,
    });
  });

  it("D3-SET-211 D3-SET-212 D3-SET-213 D3-SET-214 D3-SET-215 D3-SET-216 D3-SET-217 D3-SET-218 D3-SET-219 D3-SET-220 D3-SET-221 D3-SET-222 the single fields are read with a non-factory value", () => {
    const settings = initialAlarmSettings(
      profileAlarms({
        pauseTime: "permanent",
        audioOff: "enabled",
        volume: 9,
        reminderTone: true,
        reminderVolume: "high",
        latching: true,
        showLimits: false,
        ecgLeadOffLevel: "high",
        spo2SensorOffLevel: "medium",
        toneIntervalHighS: 4,
        toneIntervalMediumS: 25,
        toneIntervalLowS: 30,
      }),
    );
    expect(settings).toMatchObject({
      pauseTime: "permanent",
      audioOff: "enabled",
      volume: 9,
      reminderTone: true,
      reminderVolume: "high",
      latching: true,
      showLimits: false,
      ecgLeadOffLevel: "high",
      spo2SensorOffLevel: "medium",
      toneIntervalHighS: 4,
      toneIntervalMediumS: 25,
      toneIntervalLowS: 30,
    });
  });

  it.each(PARA_ROW_IDS)(
    "D3-SET-200 D3-SET-202 D3-SET-204 D3-SET-205 D3-SET-206 D3-SET-207 D3-SET-208 D3-SET-209 a non-factory limit in the profile for the row %s drives its alarm: the boundary is the profile limit",
    (row) => {
      const factory = entryOf(PROFILE_ROWS, row);
      const high = factory.adu.high - 3;
      const changed = initialAlarmSettings(
        profileAlarms({ [row]: { ...factory, adu: { ...factory.adu, high } } }),
      );
      expect(limitsOf(changed, row, "adult").high).toBe(high);
      expect(limitsOf(changed, row, "pediatric").high).toBe(factory.ped.high);
      const facts: Record<ParaRowId, Partial<AlarmFacts>> = {
        hr: { hr: high + 1 },
        pr: { pr: high + 1 },
        spo2: { spo2: high + 1 },
        nibpSys: { nibp: { systolic: high + 1, mean: 93, diastolic: 80 } },
        nibpMean: { nibp: { systolic: 120, mean: high + 1, diastolic: 80 } },
        nibpDia: { nibp: { systolic: 120, mean: 93, diastolic: high + 1 } },
        etco2: { etco2: high + 1 },
        fico2: { fico2: high + 1 },
        awrr: { awrr: high + 1 },
      };
      const settings = withRowEnabled(changed, row, true);
      expect(activeIdsOf(evaluateAt(factsWith(entryOf(facts, row)), 0, settings))).toEqual([
        `${row}TooHigh`,
      ]);
    },
  );

  it("D3-SET-203 a non-factory desaturation limit in the profile drives SpO2 Desat", () => {
    const settings = initialAlarmSettings(profileAlarms({ spo2Desat: { adu: 85, ped: 70 } }));
    expect(settings.spo2Desat).toEqual({ adu: 85, ped: 70 });
    expect(activeIdsOf(evaluateAt(factsWith({ spo2: 84 }), 0, settings))).toContain("spo2Desat");
    expect(
      activeIdsOf(evaluateAt(factsWith({ spo2: 84, category: "pediatric" }), 0, settings)),
    ).not.toContain("spo2Desat");
  });
});

describe("MonitorD3 alarm settings: the update functions", () => {
  it("D3-ALM-030 D3-SET-201 switching the HR row on switches the PR row off in the same step and the other way round", () => {
    const prOn = withRowEnabled(FACTORY_ALARMS, "pr", true);
    expect(prOn.rows.pr.enabled).toBe(true);
    expect(prOn.rows.hr.enabled).toBe(false);
    const hrOn = withRowEnabled(prOn, "hr", true);
    expect(hrOn.rows.hr.enabled).toBe(true);
    expect(hrOn.rows.pr.enabled).toBe(false);
    const off = withRowEnabled(hrOn, "hr", false);
    expect(off.rows.pr.enabled).toBe(false);
    expect(withRowEnabled(FACTORY_ALARMS, "spo2", false).rows.hr.enabled).toBe(true);
  });

  it("D3-ALM-007 a row's Level is offered as the rows say: PR offers Low, the others High and Med; another level changes nothing", () => {
    expect(OFFERED_LEVELS.pr).toEqual(["high", "medium", "low"]);
    expect(withRowLevel(FACTORY_ALARMS, "pr", "low").rows.pr.level).toBe("low");
    expect(withRowLevel(FACTORY_ALARMS, "hr", "low")).toBe(FACTORY_ALARMS);
    expect(withRowLevel(FACTORY_ALARMS, "hr", "high").rows.hr.level).toBe("high");
  });

  it("D3-ALM-007 one limit of one category changes; FiCO2 has no low limit", () => {
    const changed = withLimit(FACTORY_ALARMS, "hr", "pediatric", "low", 80);
    expect(limitsOf(changed, "hr", "pediatric")).toEqual({ high: 160, low: 80 });
    expect(limitsOf(changed, "hr", "adult")).toEqual({ high: 120, low: 50 });
    expect(withLimit(FACTORY_ALARMS, "fico2", "adult", "low", 1)).toBe(FACTORY_ALARMS);
    expect(withLimit(FACTORY_ALARMS, "fico2", "adult", "high", 6).rows.fico2.adu.high).toBe(6);
    expect(categoryKeyOf("adult")).toBe("adu");
    expect(categoryKeyOf("pediatric")).toBe("ped");
  });

  it("D3-ALM-044 the desaturation limit stays in 50 % to the SpO2 high limit - 1; raising it above the SpO2 low limit raises the low limit to the same value", () => {
    expect(withDesatLimit(FACTORY_ALARMS, "adult", 10).spo2Desat.adu).toBe(50);
    expect(withDesatLimit(FACTORY_ALARMS, "adult", 100).spo2Desat.adu).toBe(99);
    const raised = withDesatLimit(FACTORY_ALARMS, "adult", 95);
    expect(raised.spo2Desat.adu).toBe(95);
    expect(limitsOf(raised, "spo2", "adult").low).toBe(95);
    const below = withDesatLimit(FACTORY_ALARMS, "adult", 85);
    expect(limitsOf(below, "spo2", "adult").low).toBe(90);
    expect(below.spo2Desat.ped).toBe(80);
  });

  it("D3-ALM-044 D3-ALM-210 a limit of a category does not move the other category", () => {
    const ped = withDesatLimit(FACTORY_ALARMS, "pediatric", 95);
    expect(limitsOf(ped, "spo2", "pediatric").low).toBe(95);
    expect(limitsOf(ped, "spo2", "adult").low).toBe(90);
  });

  it("D3-SET-218 D3-SET-219 the session lead-off levels change without touching the profile", () => {
    expect(withEcgLeadOffLevel(FACTORY_ALARMS, "high").ecgLeadOffLevel).toBe("high");
    expect(withSpo2SensorOffLevel(FACTORY_ALARMS, "medium").spo2SensorOffLevel).toBe("medium");
    expect(monitorD3FactoryProfile.alarms.ecgLeadOffLevel).toBe("low");
  });

  it("D3-ALM-150 D3-SET-212 the volume stays in its range: 1 to 10 with audio off Disabled, 0 to 10 with Enabled", () => {
    const enabled: AlarmSettings = { ...FACTORY_ALARMS, audioOff: "enabled" };
    expect(minimumVolumeOf(FACTORY_ALARMS)).toBe(1);
    expect(minimumVolumeOf(enabled)).toBe(0);
    expect(withVolume(FACTORY_ALARMS, 0).volume).toBe(1);
    expect(withVolume(enabled, 0).volume).toBe(0);
    expect(withVolume(enabled, 99).volume).toBe(MAX_ALARM_VOLUME);
    expect(withVolume(FACTORY_ALARMS, 2)).toBe(FACTORY_ALARMS);
    expect(monitorD3FactoryProfile.alarms.volume).toBe(2);
  });

  it("D3-ALM-210 D3-ALM-207 a category change restores On/Off, Level and the limits of every row from the profile for the new category; the other category and the session values stay", () => {
    let edited = withRowEnabled(FACTORY_ALARMS, "pr", true);
    edited = withRowLevel(edited, "spo2", "high");
    edited = withLimit(edited, "hr", "pediatric", "high", 200);
    edited = withLimit(edited, "hr", "adult", "high", 110);
    edited = withDesatLimit(edited, "pediatric", 85);
    edited = withVolume(withEcgLeadOffLevel(edited, "high"), 7);
    const restored = restoredFromProfile(edited, monitorD3FactoryProfile.alarms, "pediatric");
    expect(restored.rows.hr).toMatchObject({
      enabled: true,
      adu: { high: 110, low: 50 },
      ped: { high: 160, low: 75 },
    });
    expect(restored.rows.pr.enabled).toBe(false);
    expect(restored.rows.spo2.level).toBe("medium");
    expect(restored.spo2Desat).toEqual({ adu: 80, ped: 80 });
    expect(restored.volume).toBe(7);
    expect(restored.ecgLeadOffLevel).toBe("high");
  });
});
