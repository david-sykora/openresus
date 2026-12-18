import { limitViolation } from "@openresus/device-sdk/alarms";
import type { LimitSide } from "@openresus/device-sdk/alarms";

import { entryOf } from "../lookup.js";
import { specOfAlarm } from "./alarm-catalogue.js";
import { basicPriorityOf } from "./alarm-reading.js";

import type { Armed } from "./alarm-arming.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmGate, AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings, LimitField, LimitSetting } from "./alarm-settings.js";

/** One parameter with its two limit alarms (05, "Physiological alarms"). */
interface LimitRule {
  readonly high: AlarmId;
  readonly low: AlarmId;
  /** The limits of the alarm in the setup profile. */
  readonly basic: LimitField;
  /** The critical limits that raise the same alarm to high priority (B8-ALM-038); `undefined` for none. */
  readonly critical: LimitField | undefined;
  /** The group of alarms whose arming this parameter needs. */
  readonly armed: keyof Armed;
  /** The displayed value of the parameter (B8-ALM-003). */
  readonly value: (facts: AlarmFacts) => number | undefined;
}

/** The parameters with limit alarms: HR, SpO2, PR(SpO2), the three NIBP values, EtCO2, RR (CO2) and T1 (B8-ALM-020 to B8-ALM-034). */
export const LIMIT_RULES: readonly LimitRule[] = [
  {
    high: "tachy",
    low: "brady",
    basic: "hr",
    critical: "hrCritical",
    armed: "hr",
    value: (facts) => facts.hr,
  },
  {
    high: "spo2High",
    low: "spo2Low",
    basic: "spo2",
    critical: "spo2Critical",
    armed: "spo2",
    value: (facts) => facts.spo2,
  },
  {
    high: "prHigh",
    low: "prLow",
    basic: "prSpo2",
    critical: undefined,
    armed: "spo2",
    value: (facts) => facts.pr,
  },
  {
    high: "nibpSysHigh",
    low: "nibpSysLow",
    basic: "nibpSys",
    critical: undefined,
    armed: "nibp",
    value: (facts) => facts.nibp?.systolic,
  },
  {
    high: "nibpDiaHigh",
    low: "nibpDiaLow",
    basic: "nibpDia",
    critical: undefined,
    armed: "nibp",
    value: (facts) => facts.nibp?.diastolic,
  },
  {
    high: "nibpMeanHigh",
    low: "nibpMeanLow",
    basic: "nibpMean",
    critical: undefined,
    armed: "nibp",
    value: (facts) => facts.nibp?.mean,
  },
  {
    high: "etco2High",
    low: "etco2Low",
    basic: "etco2",
    critical: undefined,
    armed: "co2",
    value: (facts) => facts.etco2,
  },
  {
    high: "rrCo2High",
    low: "rrCo2Low",
    basic: "rrCo2",
    critical: undefined,
    armed: "co2",
    value: (facts) => facts.rr,
  },
  {
    high: "t1High",
    low: "t1Low",
    basic: "t1",
    critical: undefined,
    armed: "t1",
    value: (facts) => facts.t1,
  },
];

/** The side of the limits the value violates in a limit setting that is on; `undefined` otherwise. */
function sideOf(
  value: number | undefined,
  limits: LimitSetting | undefined,
): LimitSide | undefined {
  return limits?.enabled === true ? limitViolation(value, limits) : undefined;
}

function limitOf(settings: AlarmSettings, field: LimitField): LimitSetting {
  return entryOf<LimitField, LimitSetting>(settings, field);
}

/** The reading of one direction of a parameter: the basic limit, the critical limit, the priority and the gate. */
function readingOf(
  rule: LimitRule,
  side: LimitSide,
  settings: AlarmSettings,
  facts: AlarmFacts,
  armed: Armed,
  superseded: ReadonlySet<AlarmId>,
): AlarmReading {
  const id = side === "high" ? rule.high : rule.low;
  const basic = limitOf(settings, rule.basic);
  const value = rule.value(facts);
  const critical = rule.critical === undefined ? undefined : limitOf(settings, rule.critical);
  const basicSide = sideOf(value, basic);
  const criticalSide = basic.enabled ? sideOf(value, critical) : undefined;
  const gate: AlarmGate = !basic.enabled
    ? "off"
    : !entryOf(armed, rule.armed) || superseded.has(id)
      ? "blocked"
      : "on";
  return {
    id,
    condition: basicSide === side || criticalSide === side,
    priority: criticalSide === side ? "high" : basicPriorityOf(specOfAlarm(id), settings),
    gate,
    critical: criticalSide === side,
  };
}

/**
 * The readings of every limit alarm (B8-ALM-020 to B8-ALM-034, B8-ALM-038 to B8-ALM-041,
 * B8-ALM-055): the displayed value against the basic limits, and against the critical limits while
 * the basic alarm is on; an alarm that is switched off, disarmed or superseded has its gate set.
 *
 * @param settings - The alarm settings in force.
 * @param facts - The facts of the moment.
 * @param armed - The armed groups.
 * @param superseded - The alarms that another alarm that is active keeps from being raised (B8-ALM-041, B8-ALM-064).
 * @returns Two readings per parameter, high and low.
 */
export function limitReadings(
  settings: AlarmSettings,
  facts: AlarmFacts,
  armed: Armed,
  superseded: ReadonlySet<AlarmId>,
): readonly AlarmReading[] {
  return LIMIT_RULES.flatMap((rule) => [
    readingOf(rule, "high", settings, facts, armed, superseded),
    readingOf(rule, "low", settings, facts, armed, superseded),
  ]);
}
