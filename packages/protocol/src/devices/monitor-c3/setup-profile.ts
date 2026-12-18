import { z } from "zod";

import {
  AccessSetupSchema,
  Co2SetupSchema,
  DefibSetupSchema,
  DisplaySetupSchema,
  EcgSetupSchema,
  MetronomeSetupSchema,
  NibpSetupSchema,
  OximetrySetupSchema,
  QrsPulseToneSetupSchema,
  SimulationSetupSchema,
  SystemSetupSchema,
  TelemetrySetupSchema,
  VoiceSetupSchema,
} from "./setup-groups.js";
import { AlarmsSetupSchema } from "./setup-limits.js";

/**
 * The setup profile of MonitorC3 (03-power-and-setup, "Setup profile", C3-SET-005): one field
 * for every row of the factory-defaults tables, grouped as in those tables. Units are part of the
 * field names, choices are closed unions and unknown fields are rejected. The settings of
 * "Device settings that are not profile fields" are not fields (C3-SET-006).
 */
export const SetupProfileSchema = z.strictObject({
  system: SystemSetupSchema,
  display: DisplaySetupSchema,
  ecg: EcgSetupSchema,
  qrsPulseTone: QrsPulseToneSetupSchema,
  oximetry: OximetrySetupSchema,
  co2: Co2SetupSchema,
  nibp: NibpSetupSchema,
  defib: DefibSetupSchema,
  metronome: MetronomeSetupSchema,
  voice: VoiceSetupSchema,
  access: AccessSetupSchema,
  alarms: AlarmsSetupSchema,
  simulation: SimulationSetupSchema,
  telemetry: TelemetrySetupSchema,
});

/** A setup profile of MonitorC3. */
export type SetupProfile = z.infer<typeof SetupProfileSchema>;

/**
 * The factory defaults (C3-SET-150): the default profile `factory`. The colours
 * are the dark palette and the manual-mode code is `0000` (OQ-565).
 */
export const factoryProfile: SetupProfile = {
  system: { language: "en" },
  display: { colours: "inverted" },
  ecg: {
    speedMmPerS: 25,
    amplitude: 1,
    qrsMarker: true,
    autoCurve: false,
    filter20Hz: false,
    electrodeCode: "code1",
  },
  qrsPulseTone: {
    enabled: true,
    dynamic: false,
    volume: 4,
    qrsTone: "tone2",
    pulseTone: "tone4",
  },
  oximetry: { speedMmPerS: 25, autoCurve: true, averaging: "8s" },
  co2: { speedMmPerS: 6.25, scaleMaxMmHg: 60, autoCurve: true, unit: "mmHg" },
  nibp: {
    autoIntervalMin: 5,
    autoEnabled: false,
    initialPatient: "adult",
    initialPressureAdultMmHg: 180,
    initialPressureChildMmHg: 120,
    initialPressureNeonateMmHg: 90,
    rWaveGating: true,
  },
  defib: {
    autoEnergyManualAdultJ: 200,
    reminderAnalyse: true,
    autoEnergyAedAdultJ: 200,
    aedEnergyLocked: true,
    preShockCprCompressions: "none",
    preShockCprMetronome: false,
    aedAnalysisAutostart: false,
    chargingToneAed: false,
    chargingToneManual: false,
  },
  metronome: {
    adultCompressionRatePerMin: 100,
    adultVentilation30to2S: 4,
    childCompressionRatePerMin: 100,
    childVentilation15to2S: 4,
    childVentilation30to2S: 4,
    cprIntervalMin: 2,
    cprCycleShown: true,
    compressionToneVolume: 10,
    ventilationToneVolume: 10,
    autostartAed: "off",
    autostartManual: "off",
  },
  voice: { aedPrompts: true, volume: 10 },
  access: { manualDefibCodeRequired: false, manualDefibCode: "0000" },
  alarms: {
    hrLimitsPerMin: { low: 50, high: 120 },
    spo2LimitsPercent: { low: 90, high: "off" },
    prLimitsPerMin: { low: 50, high: 120 },
    co2LimitsMmHg: { low: 30, high: 50 },
    rrLimitsPerMin: { low: 8, high: 18 },
    nibpLimitsMmHg: { systolicLow: 80, systolicHigh: 200, diastolicLow: 40, diastolicHigh: 100 },
  },
  simulation: {
    battery1: { kind: "charged", chargePercent: 100 },
    battery2: { kind: "charged", chargePercent: 100 },
    battery3: { kind: "charged", chargePercent: 100 },
    mains: false,
    selfTestResult: "pass",
    nibpDurationProfile: "realistic",
    startMode: "realistic",
    qrsToneAtSwitchOn: "off",
  },
  telemetry: { destinations: [{ name: "Site 1", kind: "fax" }], defaultDestination: null },
};
