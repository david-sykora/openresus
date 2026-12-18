import { z } from "zod";

import {
  AedSetupSchema,
  AlarmsSetupSchema,
  Co2SetupSchema,
  EventSummarySetupSchema,
  EventsSetupSchema,
  GeneralSetupSchema,
  ManualSetupSchema,
  MetronomeSetupSchema,
  MonitoringSetupSchema,
  PacingSetupSchema,
  PrinterSetupSchema,
  SimulationSetupSchema,
  TransmissionSetupSchema,
  TwelveLeadSetupSchema,
} from "./setup-groups.js";

/**
 * The setup profile of MonitorL15 (03-power-and-setup, "Setup profile"): the
 * simulated equivalent of the setup mode of the device, grouped as in the
 * table of factory defaults. Units are part of the field names, choices are
 * closed unions and unknown fields are rejected.
 */
export const SetupProfileSchema = z.strictObject({
  general: GeneralSetupSchema,
  manual: ManualSetupSchema,
  aed: AedSetupSchema,
  metronome: MetronomeSetupSchema,
  pacing: PacingSetupSchema,
  monitoring: MonitoringSetupSchema,
  twelveLead: TwelveLeadSetupSchema,
  events: EventsSetupSchema,
  alarms: AlarmsSetupSchema,
  eventSummary: EventSummarySetupSchema,
  printer: PrinterSetupSchema,
  transmission: TransmissionSetupSchema,
  co2: Co2SetupSchema,
  simulation: SimulationSetupSchema,
});

/** A setup profile of MonitorL15. */
export type SetupProfile = z.infer<typeof SetupProfileSchema>;

/**
 * The factory device ID: a neutral identifier of the simulator, which the
 * instructor can change in the setup profile (L15-SET-016, OQ-211).
 */
const FACTORY_DEVICE_ID = "SIM-0000";

/** The event list of the factory profile: page 1 left and right column, then page 2 (11-events-options-reports). */
const FACTORY_EVENT_KEYS: readonly string[] = [
  "generic",
  "oxygen",
  "ivAccess",
  "nitroglycerin",
  "morphine",
  "cancelLast",
  "intubation",
  "cpr",
  "epinephrine",
  "atropine",
  "lidocaine",
  "asa",
  "heparin",
  "thrombolytic",
  "glucose",
  "naloxone",
  "transport",
  "adenosine",
  "vasopressin",
  "amiodarone",
  "dopamine",
  "bicarb",
];

/** The factory defaults; the default profile `factory`. */
export const factoryProfile: SetupProfile = {
  general: {
    menuTimeoutS: 30,
    lineFilterHz: 60,
    clockMode: "realTime",
    language: "en",
    siteNumber: "",
    deviceId: FACTORY_DEVICE_ID,
    autoLog: true,
    trendSummaryInEventSummary: false,
  },
  manual: {
    internalPaddlesDefaultEnergyJ: 10,
    syncAfterShock: false,
    padsDefaultEnergyJ: 200,
    energyProtocolJ: null,
    voicePrompts: true,
    shockTone: true,
    manualAccess: "manualDirect",
  },
  aed: {
    passcode: "0000",
    energyProtocolJ: [200, 300, 360],
    autoAnalyze: "off",
    motionDetection: true,
    pulseCheck: "never",
    stackedShocks: false,
    cprTimeAfterShockS: 120,
    cprTimeAfterNoShockS: 120,
    initialCpr: "off",
    initialCprTimeS: 120,
    preShockCprS: "off",
  },
  metronome: {
    metronome: true,
    adultNoAirwayRatio: "30:2",
    adultAirwayRatio: "10:1",
    youthNoAirwayRatio: "15:2",
    youthAirwayRatio: "10:1",
  },
  pacing: {
    ratePpm: 60,
    currentMa: 0,
    mode: "demand",
    internalPacerDetection: false,
  },
  monitoring: {
    channel1Default: "II",
    channel2: "none",
    channel3: "none",
    spo2Tone: false,
    co2Units: "mmHg",
    nibpInitialPressureMmHg: 160,
    nibpIntervalMin: "off",
    temperatureUnit: "celsius",
    trends: true,
  },
  twelveLead: {
    autoTransmit: false,
    interpretation: true,
    format: { channelCount: 3, arrangement: "standard" },
    autoPrint: true,
  },
  events: { eventKeys: [...FACTORY_EVENT_KEYS] },
  alarms: {
    alarmVolume: 5,
    alarmsAtPowerOn: false,
    vfVtAlarmAtPowerOn: false,
  },
  eventSummary: { format: "long" },
  printer: {
    autoPrintOnDefibrillation: true,
    autoPrintOnPacing: false,
    autoPrintOnCheckPatient: false,
    autoPrintOnShockAdvisory: false,
    autoPrintOnPatientAlarms: false,
    autoPrintOnEvents: false,
    autoPrintOnInitialRhythm: false,
    ecgMode: "monitor",
    alarmWaveformsInEventSummary: true,
    eventWaveformsInEventSummary: true,
    vitalsWaveformsInEventSummary: false,
  },
  transmission: {
    defaultReport: "twelveLead",
    sites: ["Site 1"],
    defaultSite: null,
    wireless: true,
  },
  co2: { btpsCorrection: false },
  simulation: {
    battery1: { kind: "charged", chargePercent: 100 },
    battery2: { kind: "charged", chargePercent: 100 },
    auxiliaryPower: false,
    selfTestResult: "pass",
    startMode: "realistic",
    qrsVolumeAtPowerOn: 0,
  },
};
