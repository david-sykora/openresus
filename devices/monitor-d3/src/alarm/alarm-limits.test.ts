import { describe, expect, it } from "vitest";

import { PARA_ROW_IDS } from "./alarm-catalogue.js";
import {
  activeIdsOf,
  evaluateAt,
  factsWith,
  FACTORY_ALARMS,
  instanceIn,
} from "./alarm-facts.test-support.js";
import { strictLimitSide } from "./alarm-limits.js";
import { withLimit, withRowEnabled, withRowLevel } from "./alarm-settings-update.js";
import { limitsOf } from "./alarm-settings.js";

import type { AlarmId, ParaRowId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { CategoryName } from "./alarm-settings.js";

/** One row of the limit alarms: its ids and the facts that carry a value for it. */
interface RowCase {
  readonly row: ParaRowId;
  readonly high: AlarmId;
  readonly low: AlarmId | undefined;
  readonly facts: (value: number) => Partial<AlarmFacts>;
  readonly id: string;
}

const NIBP = { systolic: 120, mean: 93, diastolic: 80 };

const ROWS: readonly RowCase[] = [
  { id: "D3-ALM-020", row: "hr", high: "hrTooHigh", low: "hrTooLow", facts: (hr) => ({ hr }) },
  {
    id: "D3-ALM-021",
    row: "pr",
    high: "prTooHigh",
    low: "prTooLow",
    facts: (pr) => ({ pr }),
  },
  {
    id: "D3-ALM-022",
    row: "spo2",
    high: "spo2TooHigh",
    low: "spo2TooLow",
    facts: (spo2) => ({ spo2 }),
  },
  {
    id: "D3-ALM-023",
    row: "nibpSys",
    high: "nibpSysTooHigh",
    low: "nibpSysTooLow",
    facts: (systolic) => ({ nibp: { ...NIBP, systolic } }),
  },
  {
    id: "D3-ALM-024",
    row: "nibpMean",
    high: "nibpMeanTooHigh",
    low: "nibpMeanTooLow",
    facts: (mean) => ({ nibp: { ...NIBP, mean } }),
  },
  {
    id: "D3-ALM-025",
    row: "nibpDia",
    high: "nibpDiaTooHigh",
    low: "nibpDiaTooLow",
    facts: (diastolic) => ({ nibp: { ...NIBP, diastolic } }),
  },
  {
    id: "D3-ALM-026",
    row: "etco2",
    high: "etco2TooHigh",
    low: "etco2TooLow",
    facts: (etco2) => ({ etco2 }),
  },
  {
    id: "D3-ALM-027",
    row: "fico2",
    high: "fico2TooHigh",
    low: undefined,
    facts: (fico2) => ({ fico2 }),
  },
  {
    id: "D3-ALM-028",
    row: "awrr",
    high: "awrrTooHigh",
    low: "awrrTooLow",
    facts: (awrr) => ({ awrr }),
  },
];

const CATEGORIES: readonly CategoryName[] = ["adult", "pediatric"];

/** The row ready for its own alarms: on, with the PR row on instead of the HR row. */
function settingsFor(row: ParaRowId): typeof FACTORY_ALARMS {
  return withRowEnabled(FACTORY_ALARMS, row, true);
}

/** The ids of the limit alarms that hold for a value. */
function holding(
  rowCase: RowCase,
  value: number,
  category: CategoryName,
  settings = settingsFor(rowCase.row),
): readonly string[] {
  const facts = factsWith({ ...rowCase.facts(value), category });
  return activeIdsOf(evaluateAt(facts, 0, settings)).filter(
    (id) => id === rowCase.high || id === rowCase.low,
  );
}

describe("MonitorD3 limit alarms: the strict comparison of D3-ALM-004", () => {
  it("D3-ALM-004 a value equal to a limit holds no alarm: above the high limit is high, below the low limit is low", () => {
    expect(strictLimitSide(121, 120, 50)).toBe("high");
    expect(strictLimitSide(120, 120, 50)).toBeUndefined();
    expect(strictLimitSide(50, 120, 50)).toBeUndefined();
    expect(strictLimitSide(49, 120, 50)).toBe("low");
    expect(strictLimitSide(1, 4, undefined)).toBeUndefined();
    expect(strictLimitSide(5, 4, undefined)).toBe("high");
  });
});

describe.each(ROWS)("MonitorD3 limit alarms of the row $row", (rowCase) => {
  describe.each(CATEGORIES)("category %s", (category) => {
    it(`${rowCase.id} D3-ALM-004 D3-ALM-035 the high limit: limit - 1 and limit hold nothing, limit + 1 holds the alarm at the level of the row`, () => {
      const { high } = limitsOf(FACTORY_ALARMS, rowCase.row, category);
      expect(holding(rowCase, high - 1, category)).toEqual([]);
      expect(holding(rowCase, high, category)).toEqual([]);
      expect(holding(rowCase, high + 1, category)).toEqual([rowCase.high]);
      const facts = factsWith({ ...rowCase.facts(high + 1), category });
      expect(
        instanceIn(evaluateAt(facts, 0, settingsFor(rowCase.row)), rowCase.high)?.priority,
      ).toBe(settingsFor(rowCase.row).rows[rowCase.row].level);
    });

    it(`${rowCase.id} D3-ALM-004 the low limit: limit + 1 and limit hold nothing, limit - 1 holds the alarm; FiCO2 has none`, () => {
      const { low } = limitsOf(FACTORY_ALARMS, rowCase.row, category);
      if (low === undefined || rowCase.low === undefined) {
        expect(rowCase.row).toBe("fico2");
        expect(holding(rowCase, 0, category)).toEqual([]);
        return;
      }
      expect(holding(rowCase, low + 1, category)).toEqual([]);
      expect(holding(rowCase, low, category)).toEqual([]);
      expect(holding(rowCase, low - 1, category)).toEqual([rowCase.low]);
    });

    it(`${rowCase.id} D3-ALM-004 D3-ALM-007 a non-factory limit decides: the boundary moves with it and an active alarm ends in the frame of the change`, () => {
      const newHigh = limitsOf(FACTORY_ALARMS, rowCase.row, category).high - 2;
      const changed = withLimit(settingsFor(rowCase.row), rowCase.row, category, "high", newHigh);
      expect(holding(rowCase, newHigh, category, changed)).toEqual([]);
      expect(holding(rowCase, newHigh + 1, category, changed)).toEqual([rowCase.high]);
      const facts = factsWith({ ...rowCase.facts(newHigh + 1), category });
      const before = evaluateAt(facts, 0, settingsFor(rowCase.row));
      const wide = withLimit(settingsFor(rowCase.row), rowCase.row, category, "high", 999);
      const after = evaluateAt(facts, 10, wide, before.set);
      expect(instanceIn(after, rowCase.high)).toBeUndefined();
    });
  });

  it(`${rowCase.id} D3-ALM-004 a value that is not displayed holds no limit alarm`, () => {
    const none = factsWith({
      hr: undefined,
      pr: undefined,
      spo2: undefined,
      etco2: undefined,
      awrr: undefined,
      fico2: undefined,
      nibp: undefined,
    });
    expect(activeIdsOf(evaluateAt(none, 0, settingsFor(rowCase.row)))).toEqual([]);
  });

  it(`${rowCase.id} D3-ALM-006 a row switched Off raises none of its alarms and ends an active one in the frame of the switch`, () => {
    const { high } = limitsOf(FACTORY_ALARMS, rowCase.row, "adult");
    const facts = factsWith(rowCase.facts(high + 1));
    const on = settingsFor(rowCase.row);
    const active = evaluateAt(facts, 0, on);
    expect(instanceIn(active, rowCase.high)?.status).toBe("active");
    const off = withRowEnabled(on, rowCase.row, false);
    expect(instanceIn(evaluateAt(facts, 5, off, active.set), rowCase.high)).toBeUndefined();
    expect(holding(rowCase, high + 1, "adult", off)).toEqual([]);
  });

  it(`${rowCase.id} D3-ALM-007 D3-ALM-035 a level change reaches an active alarm at once and Too High and Too Low share the level`, () => {
    const { high } = limitsOf(FACTORY_ALARMS, rowCase.row, "adult");
    const facts = factsWith(rowCase.facts(high + 1));
    const medium = withRowLevel(settingsFor(rowCase.row), rowCase.row, "medium");
    const before = evaluateAt(facts, 0, medium);
    expect(instanceIn(before, rowCase.high)?.priority).toBe("medium");
    const raised = withRowLevel(medium, rowCase.row, "high");
    const after = evaluateAt(facts, 1, raised, before.set);
    expect(instanceIn(after, rowCase.high)?.priority).toBe("high");
    expect(
      rowCase.row === "fico2" || after.readings.find((r) => r.id === rowCase.low)?.level === "high",
    ).toBe(true);
  });
});

describe("MonitorD3 limit alarms: the nine rows", () => {
  it("D3-ALM-020 D3-ALM-021 D3-ALM-022 D3-ALM-023 D3-ALM-024 D3-ALM-025 D3-ALM-026 D3-ALM-027 D3-ALM-028 D3-ALM-035 every row of 05 is tested at limit - 1, limit and limit + 1 on both sides and both categories, and Too High and Too Low share the level of the row", () => {
    expect(ROWS.map((rowCase) => rowCase.id)).toEqual([
      "D3-ALM-020",
      "D3-ALM-021",
      "D3-ALM-022",
      "D3-ALM-023",
      "D3-ALM-024",
      "D3-ALM-025",
      "D3-ALM-026",
      "D3-ALM-027",
      "D3-ALM-028",
    ]);
    expect(ROWS.map((rowCase) => rowCase.row)).toEqual(PARA_ROW_IDS);
  });
});

describe("MonitorD3 limit alarms: timing and the rows that need a result", () => {
  it("D3-ALM-005 AL01 AL06 a limit alarm starts with the first displayed value that holds its condition and ends with the first value inside the limits: no onset delay, no hysteresis", () => {
    const high = factsWith({ hr: 121 });
    const start = evaluateAt(high, 1000);
    expect(instanceIn(start, "hrTooHigh")).toMatchObject({ status: "active", activeSinceMs: 1000 });
    const inside = evaluateAt(factsWith({ hr: 120 }), 1001, FACTORY_ALARMS, start.set);
    expect(instanceIn(inside, "hrTooHigh")).toBeUndefined();
    const again = evaluateAt(high, 1002, FACTORY_ALARMS, inside.set);
    expect(instanceIn(again, "hrTooHigh")).toMatchObject({ status: "active", activeSinceMs: 1002 });
  });

  it("D3-ALM-031 D3-ALM-032 the NIBP limit alarms follow the result 04 displays: they hold while it is displayed and end when 04 shows dashes", () => {
    const shown = factsWith({ nibp: { systolic: 161, mean: 93, diastolic: 80 } });
    const first = evaluateAt(shown, 0);
    expect(instanceIn(first, "nibpSysTooHigh")?.status).toBe("active");
    const next = evaluateAt(
      factsWith({ nibp: { systolic: 120, mean: 93, diastolic: 80 } }),
      1,
      FACTORY_ALARMS,
      first.set,
    );
    expect(instanceIn(next, "nibpSysTooHigh")).toBeUndefined();
    const dashes = evaluateAt(factsWith({ nibp: undefined }), 2, FACTORY_ALARMS, first.set);
    expect(activeIdsOf(dashes)).toEqual([]);
  });

  it("D3-ALM-215 AL16 a parameter that the mode does not display raises none of its limit alarms", () => {
    const facts = factsWith({
      hr: 140,
      spo2: 70,
      pr: 140,
      etco2: 70,
      awrr: 50,
      nibp: { systolic: 200, mean: 150, diastolic: 120 },
      blocks: { spo2: false, pr: false, co2: false, nibp: false },
    });
    const settings = withRowEnabled(FACTORY_ALARMS, "pr", true);
    expect(activeIdsOf(evaluateAt(facts, 0, settings))).toEqual([]);
    expect(
      activeIdsOf(
        evaluateAt(
          { ...facts, blocks: { spo2: true, pr: true, co2: true, nibp: true } },
          0,
          settings,
        ),
      ).length,
    ).toBeGreaterThan(4);
  });

  it("D3-ALM-061 the HR limit alarms are not suppressed by a derived alarm", () => {
    const facts = factsWith({ hr: 200, rhythm: { generatorId: "ventricular", rateBpm: 200 } });
    const first = evaluateAt(facts, 0);
    expect(activeIdsOf(first)).toContain("hrTooHigh");
    const later = evaluateAt(facts, 4000, FACTORY_ALARMS, first.set);
    expect(activeIdsOf(later)).toEqual(expect.arrayContaining(["hrTooHigh", "vTach"]));
  });
});
