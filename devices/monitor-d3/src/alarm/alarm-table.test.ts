import { describe, expect, it } from "vitest";

import { monitorD3FactoryProfile } from "@openresus/protocol";

import { withAutoLimits } from "./alarm-auto-limits.js";
import { isAlarmRow, withDefaultRows } from "./alarm-defaults.js";
import { FACTORY_ALARMS, factsWith } from "./alarm-facts.test-support.js";
import {
  withDesatLimit,
  withLimit,
  withRowEnabled,
  withRowLevel,
} from "./alarm-settings-update.js";
import { limitsOf } from "./alarm-settings.js";
import { ROWS_PER_PAGE, TABLE_ROWS, desatBoundsOf, limitBoundsOf, ruleOf } from "./alarm-table.js";

import type { ParaRowId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings, CategoryName } from "./alarm-settings.js";

const PROFILE = monitorD3FactoryProfile.alarms;

/** The facts with no displayed value, so that `Auto Limits` finds nothing to work from. */
const NO_VALUES: Partial<AlarmFacts> = {
  hr: undefined,
  pr: undefined,
  etco2: undefined,
  awrr: undefined,
  nibp: undefined,
};

/** The limits a row has in the factory settings: what a row that `Auto Limits` leaves keeps. */
function unchanged(
  row: ParaRowId,
  category: CategoryName = "adult",
): readonly [number, number | undefined] {
  const { high, low } = limitsOf(FACTORY_ALARMS, row, category);
  return [high, low];
}

/** The limits of a row after `Auto Limits` with some facts. */
function autoOf(
  row: ParaRowId,
  facts: Partial<AlarmFacts>,
  category: CategoryName = "adult",
  settings: AlarmSettings = FACTORY_ALARMS,
): readonly [number, number | undefined] {
  const next = withAutoLimits(
    settings,
    [row],
    factsWith({ ...NO_VALUES, ...facts, category }),
    PROFILE,
  );
  const { high, low } = limitsOf(next, row, category);
  return [high, low];
}

describe("MonitorD3 Para. Alarm table: rows, ranges and gaps", () => {
  it("D3-ALM-186 D3-ALM-187 OQ-2223 the rows of each opening: all ten from Alarm Setup in the order of the table, only its own rows from a parameter menu, two rows per page", () => {
    expect(TABLE_ROWS.all).toEqual([
      "hr",
      "pr",
      "spo2",
      "desat",
      "nibpSys",
      "nibpMean",
      "nibpDia",
      "etco2",
      "fico2",
      "awrr",
    ]);
    expect(TABLE_ROWS.ecg).toEqual(["hr"]);
    expect(TABLE_ROWS.pr).toEqual(["pr"]);
    expect(TABLE_ROWS.spo2).toEqual(["spo2", "desat"]);
    expect(TABLE_ROWS.nibp).toEqual(["nibpSys", "nibpMean", "nibpDia"]);
    expect(TABLE_ROWS.co2).toEqual(["etco2", "fico2", "awrr"]);
    expect(ROWS_PER_PAGE).toBe(2);
    expect(TABLE_ROWS.all.filter(isAlarmRow)).toHaveLength(9);
  });

  it.each([
    ["hr", "adult", 15, 300, 2],
    ["pr", "pediatric", 15, 300, 2],
    ["spo2", "adult", 50, 100, 1],
    ["nibpSys", "adult", 25, 290, 5],
    ["nibpSys", "pediatric", 25, 240, 5],
    ["nibpMean", "adult", 15, 260, 5],
    ["nibpMean", "pediatric", 15, 215, 5],
    ["nibpDia", "adult", 10, 250, 5],
    ["nibpDia", "pediatric", 10, 200, 5],
    ["etco2", "adult", 1, 99, 2],
    ["awrr", "pediatric", 6, 100, 2],
  ] as const)(
    "D3-ALM-190 D3-SET-200 D3-SET-209 the limits of %s (%s) lie in %i to %i with the gap %i",
    (row, category, lowMin, highMax, gap) => {
      expect(ruleOf(row, category)).toEqual({ lowMin, highMax, gap });
    },
  );

  it("D3-ALM-190 a high limit stays at least the gap above the low limit and a low limit at least the gap below the high limit; the ends of the range are the bounds", () => {
    const hr = withLimit(
      withLimit(FACTORY_ALARMS, "hr", "adult", "high", 100),
      "hr",
      "adult",
      "low",
      60,
    );
    expect(limitBoundsOf(hr, "hr", "adult", "high")).toEqual({ min: 62, max: 300 });
    expect(limitBoundsOf(hr, "hr", "adult", "low")).toEqual({ min: 15, max: 98 });
    const nibp = limitBoundsOf(FACTORY_ALARMS, "nibpSys", "adult", "high");
    expect(nibp.min).toBe((limitsOf(FACTORY_ALARMS, "nibpSys", "adult").low ?? 0) + 5);
    expect(limitBoundsOf(FACTORY_ALARMS, "spo2", "adult", "low").max).toBe(
      limitsOf(FACTORY_ALARMS, "spo2", "adult").high - 1,
    );
    expect(limitBoundsOf(FACTORY_ALARMS, "fico2", "adult", "high").max).toBe(99);
  });

  it("D3-ALM-193 D3-ALM-044 the desaturation limit stays within 50 % and one below the SpO2 high limit", () => {
    expect(desatBoundsOf(FACTORY_ALARMS, "adult")).toEqual({
      min: 50,
      max: limitsOf(FACTORY_ALARMS, "spo2", "adult").high - 1,
    });
  });
});

describe("MonitorD3 Auto Limits (D3-ALM-200 to D3-ALM-206)", () => {
  it("D3-ALM-200 D3-ALM-201 HR 80 gives the limits 64 and 100; the auto range is 35 to 240 bpm: 34 and 241 change nothing, 35 and 240 do", () => {
    expect(autoOf("hr", { hr: 80 })).toEqual([100, 64]);
    expect(autoOf("hr", { hr: 34 })).toEqual(unchanged("hr"));
    expect(autoOf("hr", { hr: 241 })).toEqual(unchanged("hr"));
    expect(autoOf("hr", { hr: 35 })).toEqual([44, 40]);
    expect(autoOf("hr", { hr: 240 })).toEqual([240, 192]);
  });

  it("D3-ALM-201 PR takes the same formula: low = max(value x 0.8, 40), high = min(value x 1.25, 240)", () => {
    expect(autoOf("pr", { pr: 100 })).toEqual([125, 80]);
    expect(autoOf("pr", { pr: 150 })).toEqual([188, 120]);
  });

  it("D3-ALM-202 NIBP-Sys low = Sys x 0.68 + 10, high = Sys x 0.86 + 38 inside Adu 45 to 270 and Ped 45 to 185; both sides of each boundary", () => {
    const sys = (value: number, category: CategoryName): readonly [number, number | undefined] =>
      autoOf("nibpSys", { nibp: { systolic: value, mean: 0, diastolic: 0 } }, category);
    expect(sys(120, "adult")).toEqual([141, 92]);
    expect(sys(44, "adult")).toEqual(unchanged("nibpSys"));
    expect(sys(45, "adult")).toEqual([77, 41]);
    expect(sys(270, "adult")).toEqual([270, 194]);
    expect(sys(271, "adult")).toEqual(unchanged("nibpSys"));
    expect(sys(185, "pediatric")[1]).toBe(136);
    expect(sys(186, "pediatric")).toEqual(unchanged("nibpSys", "pediatric"));
  });

  it("D3-ALM-202 NIBP-Dia and NIBP-Mean take their own formulas and ranges", () => {
    const row = (
      id: "nibpDia" | "nibpMean",
      diastolic: number,
      mean: number,
    ): readonly [number, number | undefined] =>
      autoOf(id, { nibp: { systolic: 120, mean, diastolic } });
    expect(row("nibpDia", 80, 0)).toEqual([101, 60]);
    expect(row("nibpMean", 0, 93)).toEqual([115, 71]);
    expect(row("nibpDia", 24, 0)).toEqual(unchanged("nibpDia"));
    expect(row("nibpMean", 0, 29)).toEqual(unchanged("nibpMean"));
  });

  it("D3-ALM-203 OQ-2225 EtCO2 by bands: below 32 and above 48 unchanged, 32 to below 35 gives 29 and 41, 35 to 45 gives the value minus and plus 6, above 45 to 48 gives 39 and 51", () => {
    const etco2 = (value: number): readonly [number, number | undefined] =>
      autoOf("etco2", { etco2: value });
    const factory = unchanged("etco2");
    expect([31, 49].map(etco2)).toEqual([factory, factory]);
    expect([32, 34].map(etco2)).toEqual([
      [41, 29],
      [41, 29],
    ]);
    expect([35, 40, 45].map(etco2)).toEqual([
      [41, 29],
      [46, 34],
      [51, 39],
    ]);
    expect([46, 48].map(etco2)).toEqual([
      [51, 39],
      [51, 39],
    ]);
  });

  it("D3-ALM-204 awRR low = max(value x 0.5, 6), high = min(value x 1.5, 30); the auto range is 6 to 55: 5 and 56 change nothing", () => {
    const factory = unchanged("awrr");
    expect(autoOf("awrr", { awrr: 5 })).toEqual(factory);
    expect(autoOf("awrr", { awrr: 56 })).toEqual(factory);
    expect(autoOf("awrr", { awrr: 6 })).toEqual([9, 6]);
    expect(autoOf("awrr", { awrr: 20 })).toEqual([30, 10]);
    expect(autoOf("awrr", { awrr: 55 })).toEqual([30, 28]);
  });

  it("D3-ALM-205 SpO2 and FiCO2 take the profile limits of the category and Desat stays", () => {
    const changed = withLimit(
      withLimit(FACTORY_ALARMS, "spo2", "adult", "low", 80),
      "fico2",
      "adult",
      "high",
      20,
    );
    const next = withAutoLimits(changed, ["spo2", "fico2"], factsWith(NO_VALUES), PROFILE);
    expect(limitsOf(next, "spo2", "adult")).toEqual(limitsOf(FACTORY_ALARMS, "spo2", "adult"));
    expect(limitsOf(next, "fico2", "adult")).toEqual(limitsOf(FACTORY_ALARMS, "fico2", "adult"));
    expect(next.spo2Desat).toBe(changed.spo2Desat);
  });

  it("D3-ALM-200 D3-ALM-206 only the rows of the open table with a displayed value change; On/Off and Level stay; the same object comes back when nothing changes", () => {
    const settings = withRowLevel(withRowEnabled(FACTORY_ALARMS, "hr", false), "hr", "high");
    const next = withAutoLimits(
      settings,
      ["hr", "etco2"],
      factsWith({ ...NO_VALUES, hr: 80, pr: 100 }),
      PROFILE,
    );
    expect(limitsOf(next, "hr", "adult")).toEqual({ high: 100, low: 64 });
    expect(next.rows.hr.enabled).toBe(false);
    expect(next.rows.hr.level).toBe("high");
    expect(limitsOf(next, "pr", "adult")).toEqual(limitsOf(settings, "pr", "adult"));
    expect(next.rows.etco2).toBe(settings.rows.etco2);
    expect(withAutoLimits(settings, ["hr"], factsWith(NO_VALUES), PROFILE)).toBe(settings);
  });

  it("D3-ALM-206 results are rounded to the nearest integer (.5 up) and clamped to the range and the gap of the row", () => {
    // 45 x 0.68 + 10 = 40.6 -> 41; 45 x 0.86 + 38 = 76.7 -> 77; HR 33.5 is outside the range.
    const [high, low] = autoOf("nibpSys", { nibp: { systolic: 45, mean: 0, diastolic: 0 } });
    expect([high, low]).toEqual([77, 41]);
    // HR 37 x 0.8 = 29.6 -> low 40 by the floor of the formula; high 46.25 -> 46.
    expect(autoOf("hr", { hr: 37 })).toEqual([46, 40]);
    // 4 / 5 x ... a low limit that would pass the gap is pulled back: awRR 6 gives 9 and 6 (gap 2).
    expect(autoOf("awrr", { awrr: 6 })).toEqual([9, 6]);
  });
});

describe("MonitorD3 Defaults (D3-ALM-207)", () => {
  it("D3-ALM-207 OQ-2225 Defaults restores On/Off, Level and the limits (with the desaturation limit) of the rows of the open table for the current category; the other rows and the other category stay", () => {
    let settings = withRowEnabled(FACTORY_ALARMS, "spo2", false);
    settings = withRowLevel(settings, "spo2", "high");
    settings = withLimit(settings, "spo2", "adult", "low", 70);
    settings = withDesatLimit(settings, "adult", 60);
    settings = withLimit(settings, "hr", "adult", "high", 150);
    settings = withLimit(settings, "spo2", "pediatric", "low", 70);
    const next = withDefaultRows(settings, PROFILE, "adult", ["spo2", "desat"]);
    expect(next.rows.spo2).toEqual({ ...FACTORY_ALARMS.rows.spo2, ped: settings.rows.spo2.ped });
    expect(next.spo2Desat.adu).toBe(FACTORY_ALARMS.spo2Desat.adu);
    expect(next.rows.hr).toBe(settings.rows.hr);
    expect(withDefaultRows(settings, PROFILE, "adult", ["hr"]).spo2Desat).toBe(settings.spo2Desat);
  });
});
