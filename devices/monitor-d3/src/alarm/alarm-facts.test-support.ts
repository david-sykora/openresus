import { EMPTY_ALARM_STATE } from "@openresus/device-sdk/alarms";
import type { AlarmInstance, AlarmSetState } from "@openresus/device-sdk/alarms";
import { monitorD3FactoryProfile } from "@openresus/protocol";

import { evaluateAlarmSet } from "./alarm-evaluate.js";
import { initialAlarmSettings } from "./alarm-settings.js";

import type { Evaluation } from "./alarm-evaluate.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings } from "./alarm-settings.js";

/** The factory thresholds of D3-SET-110 to D3-SET-116 for an adult. */
export const FACTORY_THRESHOLDS: AlarmFacts["thresholds"] = {
  asystoleDelayS: 5,
  vtachRateBpm: 130,
  vbrdRateBpm: 40,
  extremeTachyBpm: 160,
  extremeBradyBpm: 35,
};

/** The factory alarm settings (D3-SET-200 to D3-SET-222). */
export const FACTORY_ALARMS: AlarmSettings = initialAlarmSettings(monitorD3FactoryProfile.alarms);

/** Facts under which no alarm holds: Monitor mode, an adult, a valid cable ECG, normal values, every block shown. */
export const QUIET_FACTS: AlarmFacts = {
  mode: "monitor",
  category: "adult",
  blocks: { spo2: true, pr: true, co2: true, nibp: true },
  padsSource: false,
  ecgValid: true,
  hr: 70,
  pacingCaptured: false,
  rhythm: { generatorId: "sinus", rateBpm: 70 },
  thresholds: FACTORY_THRESHOLDS,
  leadOff: undefined,
  padsOff: false,
  ecgNoise: false,
  spo2: 97,
  pr: 70,
  sensorOff: false,
  noPulse: false,
  spo2Held: false,
  etco2: 38,
  awrr: 12,
  fico2: 0,
  apnea: false,
  nibp: undefined,
  nibpCondition: undefined,
  lowBattery: false,
  noBattery: false,
  depleted: false,
  pacer: [],
};

/** The quiet facts with changes. */
export function factsWith(changes: Partial<AlarmFacts>): AlarmFacts {
  return { ...QUIET_FACTS, ...changes };
}

/** One evaluation of the alarms from nothing at a time (`latchesPhysiological` on). */
export function evaluateAt(
  facts: AlarmFacts,
  nowMs = 0,
  settings: AlarmSettings = FACTORY_ALARMS,
  previous: AlarmSetState = EMPTY_ALARM_STATE,
): Evaluation {
  return evaluateAlarmSet(previous, { facts, settings, latchesPhysiological: true, nowMs });
}

/** The instance of an alarm after an evaluation. */
export function instanceIn(evaluation: Evaluation, id: string): AlarmInstance | undefined {
  return evaluation.set.instances.find((instance) => instance.id === id);
}

/** The ids of the instances after an evaluation. */
export function idsOf(evaluation: Evaluation): readonly string[] {
  return evaluation.set.instances.map((instance) => instance.id);
}

/** The ids of the instances that are active after an evaluation. */
export function activeIdsOf(evaluation: Evaluation): readonly string[] {
  return evaluation.set.instances
    .filter((instance) => instance.status === "active")
    .map((instance) => instance.id);
}
