import { z } from "zod";

import {
  AWRR_RULES,
  DESAT_MAX_PERCENT,
  DESAT_MIN_PERCENT,
  ETCO2_RULES,
  NIBP_DIA_RULES,
  NIBP_MEAN_RULES,
  NIBP_SYS_RULES,
  RATE_RULES,
  SPO2_RULES,
  anyLevelRow,
  highMediumRow,
  highOnlyRow,
} from "./setup-limits.js";
import {
  D3_ALARM_PAUSE_TIMES_MIN,
  D3AudibleVolumeSchema,
  D3PrioritySchema,
} from "./setup-values.js";

import type { AnyLevelLimitRow, CategoryLimits, HighMediumLimitRow } from "./setup-limits.js";

/** Highest FiCO2 high limit in mmHg (D3-SET-208). */
const FICO2_HIGH_MAX_MMHG = 99;

/** The SpO2 desaturation limit of one patient category in percent (D3-SET-203). */
const DesatLimitSchema = z.int().min(DESAT_MIN_PERCENT).max(DESAT_MAX_PERCENT);

/** The group `alarms` before its cross-field rules: limit rows and alarm settings (D3-SET-035, D3-SET-200 to D3-SET-222). */
const AlarmsShapeSchema = z.strictObject({
  /** Whether the service lamp flashes without a battery (D3-SET-035). */
  noBatteryStatusIndicator: z.boolean(),
  /** The HR row (D3-SET-200). */
  hr: highMediumRow(RATE_RULES, RATE_RULES),
  /** The PR row (D3-SET-201). */
  pr: anyLevelRow(RATE_RULES),
  /** The SpO2 row (D3-SET-202). */
  spo2: highMediumRow(SPO2_RULES, SPO2_RULES),
  /** The SpO2 desaturation limit per category in percent (D3-SET-203). */
  spo2Desat: z.strictObject({
    /** The limit of the adult category. */
    adu: DesatLimitSchema,
    /** The limit of the paediatric category. */
    ped: DesatLimitSchema,
  }),
  /** The systolic NIBP row (D3-SET-204). */
  nibpSys: highMediumRow(NIBP_SYS_RULES.adu, NIBP_SYS_RULES.ped),
  /** The mean NIBP row (D3-SET-205). */
  nibpMean: highMediumRow(NIBP_MEAN_RULES.adu, NIBP_MEAN_RULES.ped),
  /** The diastolic NIBP row (D3-SET-206). */
  nibpDia: highMediumRow(NIBP_DIA_RULES.adu, NIBP_DIA_RULES.ped),
  /** The EtCO2 row (D3-SET-207). */
  etco2: highMediumRow(ETCO2_RULES, ETCO2_RULES),
  /** The FiCO2 row, with a high limit only (D3-SET-208). */
  fico2: highOnlyRow(FICO2_HIGH_MAX_MMHG),
  /** The awRR row (D3-SET-209). */
  awrr: highMediumRow(AWRR_RULES, AWRR_RULES),
  /** The length of the alarm pause in minutes, or `permanent` (D3-SET-211). */
  pauseTime: z.union([z.literal("permanent"), z.literal(D3_ALARM_PAUSE_TIMES_MIN)]),
  /** Whether the audio off function is available (D3-SET-212). */
  audioOff: z.enum(["enabled", "disabled"]),
  /** The alarm volume at switch-on, 1 to 10 (D3-SET-213, OQ-2226). */
  volume: D3AudibleVolumeSchema,
  /** Whether the reminder tone is on (D3-SET-214). */
  reminderTone: z.boolean(),
  /** The volume of the reminder tone (D3-SET-215). */
  reminderVolume: D3PrioritySchema,
  /** Whether alarms latch (D3-SET-216). */
  latching: z.boolean(),
  /** Whether the alarm limits are shown next to the values (D3-SET-217). */
  showLimits: z.boolean(),
  /** The level of the ECG lead-off alarm (D3-SET-218). */
  ecgLeadOffLevel: D3PrioritySchema,
  /** The level of the SpO2 sensor-off alarm (D3-SET-219). */
  spo2SensorOffLevel: D3PrioritySchema,
  /** The interval of the high-priority tone in seconds, 3 to 15 (D3-SET-220). */
  toneIntervalHighS: z.int().min(3).max(15),
  /** The interval of the medium-priority tone in seconds, 3 to 30 (D3-SET-221). */
  toneIntervalMediumS: z.int().min(3).max(30),
  /** The interval of the low-priority tone in seconds, 16 to 30 (D3-SET-222). */
  toneIntervalLowS: z.int().min(16).max(30),
});

/** Whether the SpO2 limits of one category agree with its desaturation limit. */
function desatFits(spo2: CategoryLimits, desat: number): boolean {
  return spo2.low >= desat && desat <= spo2.high - 1;
}

/** Whether HR and PR are on together; the profile never has both on (D3-ALM-030). */
function hrAndPrOn(hr: HighMediumLimitRow, pr: AnyLevelLimitRow): boolean {
  return hr.enabled && pr.enabled;
}

/**
 * The group `alarms` (D3-SET-035, D3-SET-200 to D3-SET-222). The HR row and the PR row are never
 * both on (D3-ALM-030); the SpO2 low limit of each category is at or above its desaturation limit,
 * which is at most the SpO2 high limit minus one (D3-SET-202, D3-SET-203).
 */
export const AlarmsSetupSchema = AlarmsShapeSchema.refine(
  (alarms) => !hrAndPrOn(alarms.hr, alarms.pr),
  {
    message: "The HR alarm and the PR alarm cannot both be on",
    path: ["pr", "enabled"],
  },
)
  .refine((alarms) => desatFits(alarms.spo2.adu, alarms.spo2Desat.adu), {
    message: "The SpO2 low limit must stay at or above the desaturation limit",
    path: ["spo2", "adu", "low"],
  })
  .refine((alarms) => desatFits(alarms.spo2.ped, alarms.spo2Desat.ped), {
    message: "The SpO2 low limit must stay at or above the desaturation limit",
    path: ["spo2", "ped", "low"],
  });
