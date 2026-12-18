import { factoryProfile } from "./setup-profile.js";

import type { SetupProfile } from "./setup-profile.js";

/**
 * The `als-training` profile (B8-SET-041): an instant start, the profile name `ALS Training` and
 * the beat volume 5; every other field as `factory`. The control panel offers it as the default
 * training profile of every monitor model (B8-SET-004).
 */
export const alsTrainingProfile: SetupProfile = {
  ...factoryProfile,
  general: { ...factoryProfile.general, profileName: "ALS Training" },
  ecg: { ...factoryProfile.ecg, beatVolume: 5 },
  simulation: { ...factoryProfile.simulation, startMode: "instant" },
};

/**
 * The `alarm-training` profile (B8-SET-042): as `als-training`, with the profile name `Alarm
 * Training` and tighter limits so that a deteriorating simulated patient raises alarms early. The
 * EtCO2 limits and the critical limits keep their factory values, which stay outside the basic
 * limits (B8-ALM-187).
 */
export const alarmTrainingProfile: SetupProfile = {
  ...alsTrainingProfile,
  general: { ...alsTrainingProfile.general, profileName: "Alarm Training" },
  alarms: {
    ...alsTrainingProfile.alarms,
    hr: { enabled: true, high: 100, low: 60 },
    spo2: { enabled: true, high: "off", low: 94 },
    nibpSys: { enabled: true, high: 160, low: 100 },
    rrCo2: { enabled: true, high: 24, low: 10 },
    t1: { enabled: true, high: 38, low: 36 },
  },
};

/**
 * The built-in setup profiles of MonitorB8 by ID (`factory`, `als-training`, `alarm-training`),
 * in the order they are listed. The IDs are kebab-case and per model (B8-SET-004).
 */
export const monitorB8SetupProfiles: Readonly<Record<string, SetupProfile>> = {
  factory: factoryProfile,
  "als-training": alsTrainingProfile,
  "alarm-training": alarmTrainingProfile,
};
