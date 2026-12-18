import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmSettings } from "./alarm-settings.js";

/** The audio-off group in force: `none` or one of the four groups (B8-ALM-150, B8-SET-227). */
export type AudioOffGroup = AlarmSettings["audioOffGroup"];

/** The five groups in the order of the radio buttons of `Audible & Visual` (B8-ALM-150). */
export const AUDIO_OFF_GROUPS: readonly AudioOffGroup[] = [
  "none",
  "apnea",
  "ecg",
  "apneaEcg",
  "all",
];

/** The alarms of the apnea group (B8-ALM-151): `Apnea (CO2)`, EtCO2 and RR (CO2). */
const APNEA_GROUP: readonly AlarmId[] = [
  "apneaCo2",
  "etco2High",
  "etco2Low",
  "rrCo2High",
  "rrCo2Low",
];

/** The alarms of the ECG group (B8-ALM-151): `Tachy`, `Brady`, PR(SpO2) and the derived arrhythmias. */
const ECG_GROUP: readonly AlarmId[] = [
  "tachy",
  "brady",
  "prHigh",
  "prLow",
  "asystole",
  "vfibVtach",
  "vtach",
];

/**
 * Whether an alarm is silenced by the selected audio-off group (B8-ALM-151, B8-ALM-152): `apnea`
 * silences the apnea group, `ecg` the ECG group, `apneaEcg` both, `all` every alarm, `none` none.
 *
 * @param group - The group in force.
 * @param id - The alarm.
 * @returns `true` when the alarm never sounds.
 */
export function inAudioOffGroup(group: AudioOffGroup, id: AlarmId): boolean {
  switch (group) {
    case "none":
      return false;
    case "all":
      return true;
    case "apnea":
      return APNEA_GROUP.includes(id);
    case "ecg":
      return ECG_GROUP.includes(id);
    case "apneaEcg":
      return APNEA_GROUP.includes(id) || ECG_GROUP.includes(id);
  }
}
