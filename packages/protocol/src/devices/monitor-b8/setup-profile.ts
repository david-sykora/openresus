import { z } from "zod";

import { AlarmsSetupSchema } from "./setup-alarms.js";
import {
  Co2SetupSchema,
  EcgSetupSchema,
  GeneralSetupSchema,
  NibpSetupSchema,
  SimulationSetupSchema,
  SoundsSetupSchema,
  Spo2SetupSchema,
  TemperatureSetupSchema,
  TwelveLeadSetupSchema,
} from "./setup-groups.js";

/**
 * The setup profile of MonitorB8 (03-power-and-setup, "Setup profile", B8-SET-005): one field for
 * every row of the configuration tables, grouped as in those tables and in this order. Units are
 * part of the field names, choices are closed unions and unknown fields are rejected. There is no
 * `display` group (B8-SET-007).
 */
export const SetupProfileSchema = z.strictObject({
  general: GeneralSetupSchema,
  ecg: EcgSetupSchema,
  spo2: Spo2SetupSchema,
  nibp: NibpSetupSchema,
  co2: Co2SetupSchema,
  temperature: TemperatureSetupSchema,
  alarms: AlarmsSetupSchema,
  sounds: SoundsSetupSchema,
  twelveLead: TwelveLeadSetupSchema,
  simulation: SimulationSetupSchema,
});

/** A setup profile of MonitorB8. */
export type SetupProfile = z.infer<typeof SetupProfileSchema>;

/** The default profile `factory`: the factory column of every configuration table (B8-SET-040). */
export const factoryProfile: SetupProfile = {
  general: { language: "en", profileName: "Adult ICU" },
  ecg: {
    ecg1Lead: "II",
    ecg2Lead: "V1",
    ecg3Lead: "aVL",
    size: "1x",
    hemoSweepSpeedMmPerS: 25,
    beatVolume: 0,
    beatSource: "primaryHr",
    primaryHrSource: "auto",
  },
  spo2: { size: "1x", showPulseRate: true, averagingS: 8, variableBeatToneSource: "off" },
  nibp: {
    cycleTimeMin: 15,
    completedVolume: 3,
    displayFormat: "sysDiaMean",
    cuffSize: "adult",
    autoInitialInflate: true,
    initPressureMmHg: 135,
  },
  co2: { scaleMaxMmHg: 50, sweepSpeedMmPerS: 6.25 },
  temperature: { measurement: true, label: "T1" },
  alarms: {
    hr: { enabled: true, high: 150, low: 50 },
    hrCritical: { enabled: true, high: 180, low: 40 },
    spo2: { enabled: true, high: "off", low: 90 },
    spo2Critical: { enabled: true, high: "off", low: 88 },
    prSpo2: { enabled: false, high: 150, low: 50 },
    nibpSys: { enabled: true, high: 180, low: 80 },
    nibpMean: { enabled: true, high: 140, low: 60 },
    nibpDia: { enabled: true, high: 100, low: 40 },
    etco2: { enabled: true, high: 45, low: 30 },
    rrCo2: { enabled: true, high: 30, low: 8 },
    t1: { enabled: true, high: 39, low: 36 },
    apneaLimitS: 20,
    priority: {
      tachy: "medium",
      brady: "medium",
      vTach: "high",
      leadsOff: "medium",
      spo2High: "medium",
      spo2Low: "medium",
      spo2ProbeOff: "medium",
      nibp: "medium",
      co2: "medium",
      rrCo2: "medium",
      apneaCo2: "high",
      temperature: "medium",
    },
    volumeHighMedium: 7,
    volumeLow: 7,
    lightPercent: 100,
    audioOffGroup: "none",
    pauseExtendedMin: 2,
    latching: "highOnly",
    techDeactivation: true,
    lowToneRepeat: "once",
  },
  sounds: { touchVolume: 0, alarmToneSet: "legacy", reminderVolume: 5 },
  twelveLead: { patientDataRequired: false },
  simulation: { mains: true, startMode: "realistic" },
};
