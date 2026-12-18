import { z } from "zod";

import { MAX_PACING_CURRENT_MA } from "../../attachments.js";
import { CompressionRatioSchema, EventKeySchema, MAX_SHOCK_NUMBER } from "../../device-action.js";
import { MonitorL15BatterySchema } from "../../device-status.js";
import { ReportKindSchema } from "../../report.js";
import {
  AED_PROTOCOL_ENERGIES_J,
  ChannelWaveformSchema,
  CPR_TIMES_S,
  EcgLeadSchema,
  EnergySchema,
  EVENT_LIST_LENGTH,
  FIRST_EVENT_KEY,
  INITIAL_CPR_TIMES_S,
  LINE_FILTERS_HZ,
  MAX_ALARM_VOLUME,
  MAX_SITE_COUNT,
  MENU_TIMEOUTS_S,
  MIN_ALARM_VOLUME,
  MONITOR_L15_MAX_PACING_RATE_PPM,
  MONITOR_L15_MIN_PACING_RATE_PPM,
  NIBP_INITIAL_PRESSURES_MMHG,
  NIBP_INTERVALS_MIN,
  PadsDefaultEnergySchema,
  PasscodeSchema,
  PRE_SHOCK_CPR_TIMES_S,
  SETUP_LANGUAGES,
  ShortIdentifierSchema,
  SiteNameSchema,
} from "./setup-values.js";

/** General settings (L15-SET-011 to L15-SET-018). */
export const GeneralSetupSchema = z.strictObject({
  /** Menu timeout in seconds ("timeout speed"); pacing, 12-lead age and transmit menus always use 30 s. */
  menuTimeoutS: z.literal(MENU_TIMEOUTS_S),
  /** Line filter frequency in hertz; no visible effect. */
  lineFilterHz: z.literal(LINE_FILTERS_HZ),
  /** Clock shown in the status bar: real time or elapsed time. */
  clockMode: z.enum(["realTime", "elapsed"]),
  /** Language of the device screen. */
  language: z.enum(SETUP_LANGUAGES),
  /** Site number, up to 14 characters. */
  siteNumber: ShortIdentifierSchema,
  /** Device ID, up to 14 characters. */
  deviceId: ShortIdentifierSchema,
  /** Whether events are logged automatically. */
  autoLog: z.boolean(),
  /** Whether the Event Summary contains the trend summary. */
  trendSummaryInEventSummary: z.boolean(),
});

/** Manual mode settings (L15-SET-020 to L15-SET-026). */
export const ManualSetupSchema = z.strictObject({
  /** Default energy of the internal paddles in joules (internal paddles are not simulated). */
  internalPaddlesDefaultEnergyJ: EnergySchema,
  /** Whether sync stays on after a shock. */
  syncAfterShock: z.boolean(),
  /** Default energy of the pads in joules; the list omits 20 and 30 J. */
  padsDefaultEnergyJ: PadsDefaultEnergySchema,
  /** Energy protocol by shock number, or `null` while it is inactive. */
  energyProtocolJ: z.array(EnergySchema).min(1).max(MAX_SHOCK_NUMBER).nullable(),
  /** Whether voice prompts are on. */
  voicePrompts: z.boolean(),
  /** Whether the shock tone is on. */
  shockTone: z.boolean(),
  /** How Manual mode is reached from AED mode. */
  manualAccess: z.enum([
    "manualDirect",
    "aedDirect",
    "aedConfirmOnce",
    "aedConfirmAlways",
    "aedPasscodeOnce",
    "aedPasscodeAlways",
    "aedRestricted",
  ]),
});

const AedLevelSchema = z.literal(AED_PROTOCOL_ENERGIES_J);

/** AED energy protocol: three levels, each not lower than the one before. */
const AedEnergyProtocolSchema = z
  .tuple([AedLevelSchema, AedLevelSchema, AedLevelSchema])
  .refine(([first, second, third]) => first <= second && second <= third, {
    message: "The AED energy protocol must be ascending",
  });

/** AED mode settings (L15-SET-030 to L15-SET-040). */
export const AedSetupSchema = z.strictObject({
  /** Four-digit passcode of the manual access. */
  passcode: PasscodeSchema,
  /** Energy of the three shocks in joules, ascending, within 150 to 360 J. */
  energyProtocolJ: AedEnergyProtocolSchema,
  /** Whether analysis starts by itself. */
  autoAnalyze: z.enum(["off", "afterFirstShock"]),
  /** Whether motion is detected during analysis. */
  motionDetection: z.boolean(),
  /** When the pulse check prompt is shown. */
  pulseCheck: z.enum(["always", "afterSecondNsa", "afterEveryNsa", "never"]),
  /** Whether stacked shocks are on. */
  stackedShocks: z.boolean(),
  /** CPR time after a shock in seconds. */
  cprTimeAfterShockS: z.literal(CPR_TIMES_S),
  /** CPR time after no shock in seconds. */
  cprTimeAfterNoShockS: z.literal(CPR_TIMES_S),
  /** What the device does first when the analysis starts. */
  initialCpr: z.enum(["off", "analyzeFirst", "cprFirst"]),
  /** Initial CPR time in seconds. */
  initialCprTimeS: z.literal(INITIAL_CPR_TIMES_S),
  /** Pre-shock CPR time in seconds, or `off`. */
  preShockCprS: z.union([z.literal("off"), z.literal(PRE_SHOCK_CPR_TIMES_S)]),
});

/** CPR metronome settings (L15-SET-050 to L15-SET-054). */
export const MetronomeSetupSchema = z.strictObject({
  /** Whether the metronome is on. */
  metronome: z.boolean(),
  /** Compression to ventilation ratio, adult without airway. */
  adultNoAirwayRatio: CompressionRatioSchema,
  /** Compression to ventilation ratio, adult with airway. */
  adultAirwayRatio: CompressionRatioSchema,
  /** Compression to ventilation ratio, youth without airway. */
  youthNoAirwayRatio: CompressionRatioSchema,
  /** Compression to ventilation ratio, youth with airway. */
  youthAirwayRatio: CompressionRatioSchema,
});

/** Pacing settings (L15-SET-060 to L15-SET-063). */
export const PacingSetupSchema = z.strictObject({
  /** Pacing rate in pulses per minute, 40 to 170. */
  ratePpm: z.int().min(MONITOR_L15_MIN_PACING_RATE_PPM).max(MONITOR_L15_MAX_PACING_RATE_PPM),
  /** Pacing current in milliamperes, 0 to 200. */
  currentMa: z.int().min(0).max(MAX_PACING_CURRENT_MA),
  /** Pacing mode. */
  mode: z.enum(["demand", "nonDemand"]),
  /** Whether internal pacer detection is on. */
  internalPacerDetection: z.boolean(),
});

/** Monitoring settings (L15-SET-070 to L15-SET-078). */
export const MonitoringSetupSchema = z.strictObject({
  /** Source of channel 1 at power on: `paddles` or an ECG lead. */
  channel1Default: z.union([z.literal("paddles"), EcgLeadSchema]),
  /** Source of channel 2: none, an ECG lead, the cascade of channel 1, SpO2, CO2, P1, P2 or a trend. */
  channel2: z.union([ChannelWaveformSchema, EcgLeadSchema, z.literal("cascade")]),
  /** Source of channel 3: none, an ECG lead, SpO2, CO2, P1, P2 or a trend. */
  channel3: z.union([ChannelWaveformSchema, EcgLeadSchema]),
  /** Whether the SpO2 pulse tone is on. */
  spo2Tone: z.boolean(),
  /** Unit of CO2 values. */
  co2Units: z.enum(["mmHg", "kPa", "volPercent"]),
  /** NIBP first inflation pressure in mmHg. */
  nibpInitialPressureMmHg: z.literal(NIBP_INITIAL_PRESSURES_MMHG),
  /** NIBP measurement interval in minutes, or `off`. */
  nibpIntervalMin: z.union([z.literal("off"), z.literal(NIBP_INTERVALS_MIN)]),
  /** Unit of temperature values. */
  temperatureUnit: z.enum(["celsius", "fahrenheit"]),
  /** Whether trends are recorded. */
  trends: z.boolean(),
});

/** Format of the 12-lead report. */
export const TwelveLeadFormatSchema = z.strictObject({
  /** Number of channels of the report. */
  channelCount: z.union([z.literal(3), z.literal(4)]),
  /** Arrangement of the leads. */
  arrangement: z.enum(["standard", "cabrera"]),
});

/** 12-lead settings (L15-SET-080 to L15-SET-083). */
export const TwelveLeadSetupSchema = z.strictObject({
  /** Whether a 12-lead report is transmitted automatically. */
  autoTransmit: z.boolean(),
  /** Whether the interpretation is shown. */
  interpretation: z.boolean(),
  /** Report format. */
  format: TwelveLeadFormatSchema,
  /** Whether a 12-lead report is printed automatically. */
  autoPrint: z.boolean(),
});

/** Event list (L15-SET-090): 22 distinct event keys on two pages, the first one `generic`. */
export const EventsSetupSchema = z.strictObject({
  /** Stable keys of the events in list order. */
  eventKeys: z
    .array(EventKeySchema)
    .length(EVENT_LIST_LENGTH)
    .refine((keys) => keys[0] === FIRST_EVENT_KEY, {
      message: `The first event must be ${FIRST_EVENT_KEY}`,
    })
    .refine((keys) => new Set(keys).size === keys.length, {
      message: "The events must be distinct",
    }),
});

/** Alarm settings (L15-SET-100 to L15-SET-102). */
export const AlarmsSetupSchema = z.strictObject({
  /** Alarm volume, 1 to 10. */
  alarmVolume: z.int().min(MIN_ALARM_VOLUME).max(MAX_ALARM_VOLUME),
  /** Whether alarms are on at power on. */
  alarmsAtPowerOn: z.boolean(),
  /** Whether the VF/VT alarm is on at power on. */
  vfVtAlarmAtPowerOn: z.boolean(),
});

/** Event Summary settings (L15-SET-110). */
export const EventSummarySetupSchema = z.strictObject({
  /** Format of the printed Event Summary. */
  format: z.enum(["short", "medium", "long"]),
});

/** Printer settings (L15-SET-111 to L15-SET-114). */
export const PrinterSetupSchema = z.strictObject({
  /** Print automatically on defibrillation. */
  autoPrintOnDefibrillation: z.boolean(),
  /** Print automatically on pacing. */
  autoPrintOnPacing: z.boolean(),
  /** Print automatically on check patient. */
  autoPrintOnCheckPatient: z.boolean(),
  /** Print automatically on shock advisory. */
  autoPrintOnShockAdvisory: z.boolean(),
  /** Print automatically on patient alarms. */
  autoPrintOnPatientAlarms: z.boolean(),
  /** Print automatically on events. */
  autoPrintOnEvents: z.boolean(),
  /** Print automatically on the initial rhythm. */
  autoPrintOnInitialRhythm: z.boolean(),
  /** ECG mode of the printer: monitor (1 to 30 Hz) or diagnostic (0.05 to 40 Hz). */
  ecgMode: z.enum(["monitor", "diagnostic"]),
  /** Whether alarm waveforms are in the Event Summary. */
  alarmWaveformsInEventSummary: z.boolean(),
  /** Whether event waveforms are in the Event Summary. */
  eventWaveformsInEventSummary: z.boolean(),
  /** Whether vital sign waveforms are in the Event Summary. */
  vitalsWaveformsInEventSummary: z.boolean(),
});

/** Transmission settings (L15-SET-120 to L15-SET-123). */
export const TransmissionSetupSchema = z
  .strictObject({
    /** Report a transmission sends by default: the 12-lead or the Event Summary (L15-REP-020). */
    defaultReport: ReportKindSchema.extract(["twelveLead", "eventSummary"]),
    /** Named receiving stations, up to 72 of up to 14 characters. */
    sites: z.array(SiteNameSchema).max(MAX_SITE_COUNT),
    /** Name of the default site, or `null` for none. */
    defaultSite: SiteNameSchema.nullable(),
    /** Whether wireless is on. */
    wireless: z.boolean(),
  })
  .refine(
    (transmission) =>
      transmission.defaultSite === null || transmission.sites.includes(transmission.defaultSite),
    {
      message: "The default site must be one of the sites",
      path: ["defaultSite"],
    },
  );

/** CO2 settings (L15-SET-079). */
export const Co2SetupSchema = z.strictObject({
  /** Whether the BTPS correction is on; no visible effect. */
  btpsCorrection: z.boolean(),
});

/** The QRS volume a power-on starts with, 0 (off) to 10 (L15-SET-212). */
export const MAX_QRS_VOLUME = 10;

/** Simulation settings (L15-SET-130 to L15-SET-132, L15-SET-211, L15-SET-212). */
export const SimulationSetupSchema = z.strictObject({
  /** Content of battery well 1 at power on. */
  battery1: MonitorL15BatterySchema,
  /** Content of battery well 2 at power on. */
  battery2: MonitorL15BatterySchema,
  /** Whether auxiliary power is connected. */
  auxiliaryPower: z.boolean(),
  /** Result of the self-test. */
  selfTestResult: z.enum(["pass", "fail"]),
  /** How the device starts: `instant` skips the whole start-up sequence, `realistic` takes 8 s (L15-PWR-042). */
  startMode: z.enum(["instant", "realistic"]),
  /** The QRS volume of the HR area menu at every power-on, 0 (off, the device's own value) to 10 (L15-SET-212). */
  qrsVolumeAtPowerOn: z.int().min(0).max(MAX_QRS_VOLUME),
});
