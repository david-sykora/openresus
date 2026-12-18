import { specOfAlarm } from "./alarm-catalogue.js";
import { basicPriorityOf } from "./alarm-reading.js";

import type { Armed } from "./alarm-arming.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmGate, AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type { RhythmClass } from "./rhythm-class.js";

/** The alarms that supersede others while they are active, evaluated before the rest (B8-ALM-041, B8-ALM-064). */
export const LETHAL_IDS = [
  "asystole",
  "vfibVtach",
  "vtach",
  "apneaCo2",
] as const satisfies readonly AlarmId[];

/** The derived arrhythmia alarm of each rhythm class (B8-ALM-035 to B8-ALM-037, B8-ALM-060). */
const DERIVED: readonly (readonly [AlarmId, RhythmClass])[] = [
  ["asystole", "asystole"],
  ["vfibVtach", "chaotic"],
  ["vtach", "ventricularTachycardia"],
];

function readingOf(
  id: AlarmId,
  condition: boolean,
  gate: AlarmGate,
  settings: AlarmSettings,
  forcedHigh = false,
): AlarmReading {
  return {
    id,
    condition,
    priority: forcedHigh ? "high" : basicPriorityOf(specOfAlarm(id), settings),
    gate,
  };
}

/** The gate of an alarm that has no on/off setting: raised while armed. */
function armedGate(armed: boolean): AlarmGate {
  return armed ? "on" : "blocked";
}

/** The gate of `Apnea (CO2)`: `off` while its alarm is switched off (B8-ALM-004, B8-ALM-184, OQ-1477), else as the CO2 alarms are armed. */
function apneaGate(armed: boolean, apneaAlarmOn: boolean): AlarmGate {
  return apneaAlarmOn ? armedGate(armed) : "off";
}

/**
 * The readings of the derived arrhythmia alarms and of `Apnea (CO2)` (B8-ALM-033, B8-ALM-035 to
 * B8-ALM-037, B8-ALM-060 to B8-ALM-066): a derived alarm holds while the rhythm is of its class and
 * the HR alarms are armed, `Apnea (CO2)` while the CO2 channel shows the apnea and the CO2 alarms
 * are armed. `Apnea (CO2)` is switched off by the `Alarm On`/`Alarm Off` list of the CO2 menu, which the
 * setup profile does not have (OQ-1462, OQ-1477).
 *
 * @param settings - The alarm settings in force.
 * @param facts - The facts of the moment.
 * @param armed - The armed groups.
 * @param vtachHigh - `V Tach` is forced to high priority (B8-ALM-148).
 * @param apneaAlarmOn - `Apnea (CO2)` is switched on (B8-ALM-184, OQ-1477).
 * @returns One reading per derived arrhythmia alarm and one for `Apnea (CO2)`; they supersede other alarms while active (B8-ALM-041, B8-ALM-064).
 */
export function lethalReadings(
  settings: AlarmSettings,
  facts: AlarmFacts,
  armed: Armed,
  vtachHigh = false,
  apneaAlarmOn = true,
): readonly AlarmReading[] {
  return [
    ...DERIVED.map(([id, rhythm]) =>
      readingOf(
        id,
        facts.rhythm === rhythm,
        armedGate(armed.hr),
        settings,
        id === "vtach" && vtachHigh,
      ),
    ),
    readingOf("apneaCo2", facts.co2Apnea, apneaGate(armed.co2, apneaAlarmOn), settings),
  ];
}
