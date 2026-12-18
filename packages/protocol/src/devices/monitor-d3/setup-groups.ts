import { z } from "zod";

import {
  D3_APNEA_TIMES_S,
  D3_CO2_SCALES_KPA,
  D3_CO2_SCALES_MMHG,
  D3_CO2_SWEEPS_MM_PER_S,
  D3_ECG_GAINS,
  D3_ECG_LEADS,
  D3_ECG_SWEEPS_MM_PER_S,
  D3_LANGUAGES,
  D3_MAX_PROFILE_NAME_CHARS,
  D3_SPO2_SWEEPS_MM_PER_S,
  D3_THREE_LEAD_LEADS,
  D3BatterySettingSchema,
  D3LevelSchema,
  D3NibpIntervalMinSchema,
  D3VolumeSchema,
  steppedInt,
} from "./setup-values.js";

/** General settings (D3-SET-010 to D3-SET-013). */
export const GeneralSetupSchema = z.strictObject({
  /** Language of the device screen: the locales that have a catalogue (D3-SET-010). */
  language: z.enum(D3_LANGUAGES),
  /** The patient category at switch-on, `adult` (shown `Adu`) or `pediatric` (shown `Ped`); no neonate (D3-SET-011). */
  patientCategory: z.enum(["adult", "pediatric"]),
  /** The name of the profile for the instructor, 1 to 20 characters; not shown on the device screen (D3-SET-012). */
  profileName: z.string().min(1).max(D3_MAX_PROFILE_NAME_CHARS),
  /** The order of the date in the patient information area (D3-SET-013). */
  dateFormat: z.enum(["yyyy-mm-dd", "mm-dd-yyyy", "dd-mm-yyyy"]),
});

/** Display settings (D3-SET-020, D3-SET-021, D3-SET-160 to D3-SET-163). */
export const DisplaySetupSchema = z.strictObject({
  /** Whether the high-contrast palette is on at switch-on (D3-SET-020). */
  highContrast: z.boolean(),
  /** Brightness at switch-on, 1 to 10 (D3-SET-021). */
  brightness: z.int().min(1).max(10),
  /** The waveform of row 2 of Monitor mode with a three-lead cable (D3-SET-160). */
  wave2ThreeLead: z.enum(["pleth", "co2"]),
  /** The waveform of row 3 of Monitor mode with a three-lead cable (D3-SET-161). */
  wave3ThreeLead: z.enum(["pleth", "co2"]),
  /** The waveform of row 2 of Monitor mode with a five-lead cable (D3-SET-162). */
  wave2FiveLead: z.enum(["ecg2", "pleth", "co2"]),
  /** The waveform of row 3 of Monitor mode with a five-lead cable (D3-SET-163). */
  wave3FiveLead: z.enum(["ecg2", "pleth", "co2"]),
});

/** Message of an ECG1 lead that a three-lead cable cannot show. */
const THREE_LEAD_MESSAGE = "A three-lead cable shows only the leads I, II and III as ECG1";

/** Message of two ECG rows that show the same lead. */
const DISTINCT_LEADS_MESSAGE = "ECG2 must show another lead than ECG1";

/** The group `ecg` before its cross-field rules (D3-SET-100 to D3-SET-116). */
const EcgShapeSchema = z.strictObject({
  /** The cable the device has: three leads or five leads (D3-SET-100). */
  leadSet: z.enum(["threeLead", "fiveLead"]),
  /** The lead of the first ECG row (D3-SET-101). */
  ecg1Lead: z.enum(D3_ECG_LEADS),
  /** The lead of the second ECG row, which exists with five leads only (D3-SET-102). */
  ecg2Lead: z.enum(D3_ECG_LEADS),
  /** The gain at switch-on (D3-SET-103). */
  gain: z.enum(D3_ECG_GAINS),
  /** The sweep speed in mm per second (D3-SET-104). */
  sweepMmPerS: z.literal(D3_ECG_SWEEPS_MM_PER_S),
  /** The bandwidth of the ECG (D3-SET-105). */
  bandwidth: z.enum(["monitor", "therapy"]),
  /** The frequency of the mains filter in Hz (D3-SET-106). */
  notchHz: z.union([z.literal(50), z.literal(60)]),
  /** The volume of the QRS tone, 0 to 10 (D3-SET-107). */
  qrsVolume: D3VolumeSchema,
  /** Whether the patient has a pacemaker (`Paced`) (D3-SET-108). */
  paced: z.boolean(),
  /** Whether the arrhythmia analysis is on (D3-SET-109). */
  arrhythmia: z.boolean(),
  /** `Asystole Delay` in seconds, 3 to 10 (D3-SET-110). */
  asystoleDelayS: z.int().min(3).max(10),
  /** `V-Tach Rate` in 1/min, 100 to 200 in steps of 5 (D3-SET-111). */
  vtachRateBpm: steppedInt(100, 200, 5),
  /** `Vbrd Rate` in 1/min, 15 to 60 in steps of 5 (D3-SET-112). */
  vbrdRateBpm: steppedInt(15, 60, 5),
  /** `Extreme Tachy` of the adult category in 1/min, 60 to 300 in steps of 5 (D3-SET-113). */
  extremeTachyAduBpm: steppedInt(60, 300, 5),
  /** `Extreme Tachy` of the paediatric category in 1/min, 60 to 300 in steps of 5 (D3-SET-114). */
  extremeTachyPedBpm: steppedInt(60, 300, 5),
  /** `Extreme Brady` of the adult category in 1/min, 15 to 120 in steps of 5 (D3-SET-115). */
  extremeBradyAduBpm: steppedInt(15, 120, 5),
  /** `Extreme Brady` of the paediatric category in 1/min, 15 to 120 in steps of 5 (D3-SET-116). */
  extremeBradyPedBpm: steppedInt(15, 120, 5),
});

/** Whether a lead can be ECG1 of a three-lead cable. */
function isThreeLeadLead(lead: string): boolean {
  return D3_THREE_LEAD_LEADS.some((allowed) => allowed === lead);
}

/**
 * The group `ecg` (D3-SET-100 to D3-SET-116). With a three-lead cable ECG1 is one of I, II and
 * III; ECG2 shows another lead than ECG1 (ECG2 exists with five leads only, D3-ECG-010, so the
 * factory lead V is valid with three leads).
 */
export const EcgSetupSchema = EcgShapeSchema.refine(
  (ecg) => ecg.leadSet === "fiveLead" || isThreeLeadLead(ecg.ecg1Lead),
  { message: THREE_LEAD_MESSAGE, path: ["ecg1Lead"] },
).refine((ecg) => ecg.ecg1Lead !== ecg.ecg2Lead, {
  message: DISTINCT_LEADS_MESSAGE,
  path: ["ecg2Lead"],
});

/** SpO2 settings (D3-SET-130 to D3-SET-132). */
export const Spo2SetupSchema = z.strictObject({
  /** The sweep speed of the pleth in mm per second (D3-SET-130). */
  sweepMmPerS: z.literal(D3_SPO2_SWEEPS_MM_PER_S),
  /** The sensitivity of the pulse detection (D3-SET-131). */
  sensitivity: D3LevelSchema,
  /** Whether the SpO2 alarm status is held while an NIBP measurement runs (D3-SET-132, OQ-2169). */
  nibpSimul: z.boolean(),
});

/** NIBP settings (D3-SET-140). */
export const NibpSetupSchema = z.strictObject({
  /** The interval of the automatic measurement in minutes, or `manual` (D3-SET-140). */
  interval: z.union([z.literal("manual"), D3NibpIntervalMinSchema]),
});

/** CO2 settings (D3-SET-150 to D3-SET-155). */
export const Co2SetupSchema = z.strictObject({
  /** The unit of the CO2 values (D3-SET-150). */
  unit: z.enum(["mmHg", "kPa"]),
  /** The sweep speed in mm per second (D3-SET-151). */
  sweepMmPerS: z.literal(D3_CO2_SWEEPS_MM_PER_S),
  /** The upper end of the scale in mmHg (D3-SET-152). */
  scaleMmHg: z.literal(D3_CO2_SCALES_MMHG),
  /** The upper end of the scale in kPa (D3-SET-153). */
  scaleKpa: z.literal(D3_CO2_SCALES_KPA),
  /** The time in seconds without a breath before the apnea alarm (D3-SET-154). */
  apneaTimeS: z.literal(D3_APNEA_TIMES_S),
  /** How the waveform is drawn (D3-SET-155). */
  waveType: z.enum(["draw", "fill"]),
});

/** Sound settings (D3-SET-300). */
export const SoundsSetupSchema = z.strictObject({
  /** The volume of the key tone, 0 to 10 (D3-SET-300). */
  keyVolume: D3VolumeSchema,
});

/** Simulation settings, instructor side, applied at once (D3-SET-040 to D3-SET-042, D3-SET-460). */
export const SimulationSetupSchema = z.strictObject({
  /** What the battery slot holds; the instructor condition `slot1` wins (D3-SET-040). */
  battery1: D3BatterySettingSchema,
  /** Whether mains power is connected; the instructor condition `mains` wins (D3-SET-041). */
  mains: z.boolean(),
  /** Whether the pads cable is plugged into the therapy port; the instructor condition `therapyCable` wins (D3-SET-042). */
  therapyCable: z.boolean(),
  /** The contact impedance of the pads in ohms, 25 to 400 (D3-SET-460). */
  padImpedanceOhm: z.int().min(25).max(400),
});
