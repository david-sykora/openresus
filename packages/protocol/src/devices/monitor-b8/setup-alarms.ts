import { z } from "zod";

import {
  CRITICAL_OUTSIDE_MESSAGE,
  Etco2LimitsSchema,
  HrLimitsSchema,
  NibpLimitsSchema,
  PrLimitsSchema,
  RrLimitsSchema,
  Spo2LimitsSchema,
  TemperatureLimitsSchema,
  criticalOutsideBasic,
} from "./setup-limits.js";
import { B8AudibleVolumeSchema, steppedInt } from "./setup-values.js";

/** The priority sets of the alarms that can be set: every priority, the two upper ones, the two lower ones (B8-SET-212 to B8-SET-223). */
const HIGH_MEDIUM_LOW = z.enum(["high", "medium", "low"]);
const HIGH_MEDIUM = z.enum(["high", "medium"]);
const MEDIUM_LOW = z.enum(["medium", "low"]);

/** The priorities of the alarms that can be set (B8-SET-212 to B8-SET-223). */
export const AlarmPrioritiesSetupSchema = z.strictObject({
  /** `Tachy/PR high`. */
  tachy: HIGH_MEDIUM_LOW,
  /** `Brady/PR low`. */
  brady: HIGH_MEDIUM_LOW,
  /** `V Tach`. */
  vTach: HIGH_MEDIUM_LOW,
  /** `ECG leads off`. */
  leadsOff: HIGH_MEDIUM_LOW,
  /** `SpO2 high`. */
  spo2High: HIGH_MEDIUM,
  /** `SpO2 low`. */
  spo2Low: HIGH_MEDIUM,
  /** `SpO2 probe off`. */
  spo2ProbeOff: MEDIUM_LOW,
  /** `NIBP high/low`. */
  nibp: HIGH_MEDIUM_LOW,
  /** `CO2 high/low`. */
  co2: HIGH_MEDIUM,
  /** `RR (CO2) high/low`. */
  rrCo2: HIGH_MEDIUM,
  /** `Apnea (CO2)`. */
  apneaCo2: HIGH_MEDIUM,
  /** `Temp high/low`. */
  temperature: HIGH_MEDIUM_LOW,
});

/** The group `alarms` before its cross-field rules: limits, priorities and alarm settings (B8-SET-200 to B8-SET-231). */
const AlarmsShapeSchema = z.strictObject({
  /** HR limits in 1/min (B8-SET-200). */
  hr: HrLimitsSchema,
  /** Critical HR limits in 1/min (B8-SET-201). */
  hrCritical: HrLimitsSchema,
  /** SpO2 limits in percent (B8-SET-202). */
  spo2: Spo2LimitsSchema,
  /** Critical SpO2 limits in percent (B8-SET-203). */
  spo2Critical: Spo2LimitsSchema,
  /** PR (SpO2) limits in 1/min (B8-SET-204). */
  prSpo2: PrLimitsSchema,
  /** NIBP systolic limits in mmHg (B8-SET-205). */
  nibpSys: NibpLimitsSchema,
  /** NIBP mean limits in mmHg (B8-SET-206). */
  nibpMean: NibpLimitsSchema,
  /** NIBP diastolic limits in mmHg (B8-SET-207). */
  nibpDia: NibpLimitsSchema,
  /** EtCO2 limits in mmHg (B8-SET-208). */
  etco2: Etco2LimitsSchema,
  /** RR (CO2) limits in 1/min (B8-SET-209). */
  rrCo2: RrLimitsSchema,
  /** Temperature 1 limits in degrees Celsius (B8-SET-210). */
  t1: TemperatureLimitsSchema,
  /** The apnea limit in seconds, 10 to 60 in steps of 5 (B8-SET-211). */
  apneaLimitS: steppedInt(10, 60, 5),
  /** The priorities of the alarms that can be set (B8-SET-212 to B8-SET-223). */
  priority: AlarmPrioritiesSetupSchema,
  /** Volume of the high and medium priority tones, 1 to 10 (B8-SET-224). */
  volumeHighMedium: B8AudibleVolumeSchema,
  /** Volume of the low priority tone, 1 to 10 (B8-SET-225). */
  volumeLow: B8AudibleVolumeSchema,
  /** Brightness of the alarm light in percent, 10 to 100 in steps of 10 (B8-SET-226). */
  lightPercent: steppedInt(10, 100, 10),
  /** Which audible alarm groups are switched off permanently (B8-SET-227). */
  audioOffGroup: z.enum(["none", "apnea", "ecg", "apneaEcg", "all"]),
  /** Length of the extended audio pause in minutes (B8-SET-228). */
  pauseExtendedMin: z.union([z.literal(2), z.literal(5)]),
  /** Which alarms latch (B8-SET-229). */
  latching: z.enum(["highOnly", "all", "none"]),
  /** Whether a technical alarm can be deactivated (B8-SET-230). */
  techDeactivation: z.boolean(),
  /** Whether a low priority tone repeats (B8-SET-231). */
  lowToneRepeat: z.enum(["once", "every25s"]),
});

/**
 * The group `alarms` (B8-SET-200 to B8-SET-231). A critical limit object stays outside its basic
 * one, for the HR and for SpO2 (B8-ALM-187).
 */
export const AlarmsSetupSchema = AlarmsShapeSchema.refine(
  (alarms) => criticalOutsideBasic(alarms.hr, alarms.hrCritical),
  { message: CRITICAL_OUTSIDE_MESSAGE, path: ["hrCritical"] },
).refine((alarms) => criticalOutsideBasic(alarms.spo2, alarms.spo2Critical), {
  message: CRITICAL_OUTSIDE_MESSAGE,
  path: ["spo2Critical"],
});
