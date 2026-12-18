import { entryOf } from "../lookup.js";
import { limitsOf } from "./alarm-settings.js";

import type { LimitAlarmId, LimitAlarmRef, LimitSide, ParaRowId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings } from "./alarm-settings.js";

/**
 * The side of a limit a value violates (D3-ALM-004): strictly above the high limit is `high`,
 * strictly below the low limit is `low`, a value equal to a limit holds none. The SDK `limitViolation`
 * is inclusive and MonitorB8 depends on it, so the device compares by itself.
 *
 * @param value - The displayed value.
 * @param high - The high limit.
 * @param low - The low limit; `undefined` for a row with a high limit only (`FiCO2`).
 * @returns The violated side, or `undefined`.
 */
export function strictLimitSide(
  value: number,
  high: number,
  low: number | undefined,
): LimitSide | undefined {
  if (value > high) {
    return "high";
  }
  return low !== undefined && value < low ? "low" : undefined;
}

/** The side a limit alarm id names. */
export function sideOfLimitAlarm(id: LimitAlarmId): LimitSide {
  return id.endsWith("TooHigh") ? "high" : "low";
}

/** The displayed value each row compares (D3-ALM-106, D3-ALM-031). */
const VALUE_OF_ROW: Readonly<Record<ParaRowId, (facts: AlarmFacts) => number | undefined>> = {
  hr: (facts) => facts.hr,
  pr: (facts) => facts.pr,
  spo2: (facts) => facts.spo2,
  nibpSys: (facts) => facts.nibp?.systolic,
  nibpMean: (facts) => facts.nibp?.mean,
  nibpDia: (facts) => facts.nibp?.diastolic,
  etco2: (facts) => facts.etco2,
  fico2: (facts) => facts.fico2,
  awrr: (facts) => facts.awrr,
};

/** Whether the layout of the current mode shows the block of a row (D3-ALM-215). */
function rowDisplayed(row: ParaRowId, facts: AlarmFacts): boolean {
  switch (row) {
    case "hr":
      return true;
    case "pr":
      return facts.blocks.pr;
    case "spo2":
      return facts.blocks.spo2;
    case "nibpSys":
    case "nibpMean":
    case "nibpDia":
      return facts.blocks.nibp;
    case "etco2":
    case "fico2":
    case "awrr":
      return facts.blocks.co2;
  }
}

/**
 * The reading of one limit alarm (D3-ALM-004 to D3-ALM-007, D3-ALM-035): the displayed value of the
 * row against the limits of the category in force; the level is the level of the row.
 *
 * @param ref - The limit alarm and its row.
 * @param facts - The alarm facts.
 * @param settings - The alarm settings in force.
 * @returns The reading.
 */
export function limitReading(
  { id, row }: LimitAlarmRef,
  facts: AlarmFacts,
  settings: AlarmSettings,
): AlarmReading {
  const rowSettings = entryOf(settings.rows, row);
  const limits = limitsOf(settings, row, facts.category);
  const value = entryOf(VALUE_OF_ROW, row)(facts);
  const violated =
    value === undefined ? undefined : strictLimitSide(value, limits.high, limits.low);
  return {
    id,
    condition: violated === sideOfLimitAlarm(id),
    enabled: rowSettings.enabled && rowDisplayed(row, facts),
    level: rowSettings.level,
    onsetDelayMs: 0,
  };
}
