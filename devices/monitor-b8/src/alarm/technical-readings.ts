import { specOfAlarm } from "./alarm-catalogue.js";
import { basicPriorityOf } from "./alarm-reading.js";

import type { Arming } from "./alarm-arming.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings } from "./alarm-settings.js";

/** The technical NIBP alarms; at most one of them holds (B8-ALM-073). */
export const NIBP_TECHNICAL_IDS = [
  "checkNibp",
  "nibpAirLeakageAlarm",
  "nibpCuffOcclusion",
  "nibpCuffLooseAlarm",
] as const satisfies readonly AlarmId[];

function reading(id: AlarmId, condition: boolean, settings: AlarmSettings): AlarmReading {
  return { id, condition, priority: basicPriorityOf(specOfAlarm(id), settings), gate: "on" };
}

/**
 * The readings of the technical alarms (B8-ALM-070 to B8-ALM-073, B8-ALM-078): they have no
 * arming and no setting that switches them off, and they never latch (B8-ALM-076).
 *
 * - `Leads off`: the ECG was valid at least once and now is not (B8-ALM-070, OQ-1457).
 * - `SpO2 probe off`: SpO2 values were displayed and the probe is off (B8-ALM-071); the onset delay
 *   of 5 s belongs to the catalogue.
 * - `No SpO2 pulse`: values were displayed, the probe is on, the patient has no pulse and the values
 *   are gone (B8-ALM-078, OQ-1463).
 * - `Check sample line`: CO2 was measured and the line is off (B8-ALM-072).
 * - The four NIBP alarms: the one the last measurement ended with (B8-ALM-073).
 *
 * @param settings - The alarm settings in force.
 * @param facts - The facts of the moment.
 * @param arming - The arming, which remembers that the ECG was valid.
 * @returns One reading per technical alarm.
 */
export function technicalReadings(
  settings: AlarmSettings,
  facts: AlarmFacts,
  arming: Arming,
): readonly AlarmReading[] {
  return [
    reading("leadsOff", arming.ecgSeenValid && !facts.ecgValid, settings),
    reading("spo2ProbeOff", facts.spo2Seen && !facts.spo2ProbeOn, settings),
    reading(
      "noSpo2Pulse",
      facts.spo2Seen && facts.spo2ProbeOn && facts.spo2NoPulse && facts.spo2 === undefined,
      settings,
    ),
    reading("checkSampleLine", facts.co2Seen && !facts.co2LineOn, settings),
    ...NIBP_TECHNICAL_IDS.map((id) => reading(id, facts.nibpTechnical === id, settings)),
  ];
}
