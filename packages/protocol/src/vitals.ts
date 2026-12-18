import { z } from "zod";

import { MAX_RATE_BPM } from "./patient-rhythm.js";

/** Lowest accepted body temperature in degrees Celsius. */
export const MIN_TEMPERATURE_C = 20;

/** Highest accepted body temperature in degrees Celsius. */
export const MAX_TEMPERATURE_C = 45;

/** Highest accepted non-invasive blood pressure (systolic, mean) in mmHg. */
const MAX_SYSTOLIC_MMHG = 250;
/** Highest accepted diastolic blood pressure in mmHg. */
const MAX_DIASTOLIC_MMHG = 150;
/** Highest accepted EtCO2 in mmHg. */
const MAX_ETCO2_MMHG = 100;
/** Highest accepted respiratory rate in breaths per minute. */
const MAX_RR_PER_MIN = 60;
/** Highest accepted perfusion index in percent. */
const MAX_PERFUSION_INDEX_PERCENT = 20;
/** Highest accepted percentage value (SpO2, COHb, MetHb). */
const MAX_PERCENT = 100;

/**
 * Ranges of the numeric vitals, as the value schemas before nullability is
 * applied. Shared by {@link VitalsSchema} and the
 * `setVitals` command so both use identical bounds.
 */
export const NUMERIC_VITAL_SHAPE = {
  /** Heart rate in beats per minute (bpm), 0 to 300. */
  hr: z.number().min(0).max(MAX_RATE_BPM),
  /** Peripheral oxygen saturation in percent (%), 0 to 100. */
  spo2: z.number().min(0).max(MAX_PERCENT),
  /** Systolic blood pressure in mmHg, 0 to 250. */
  systolic: z.number().min(0).max(MAX_SYSTOLIC_MMHG),
  /** Diastolic blood pressure in mmHg, 0 to 150. */
  diastolic: z.number().min(0).max(MAX_DIASTOLIC_MMHG),
  /** Mean arterial pressure in mmHg, 0 to 250. */
  mean: z.number().min(0).max(MAX_SYSTOLIC_MMHG),
  /** End-tidal CO2 in mmHg, 0 to 100. */
  etco2: z.number().min(0).max(MAX_ETCO2_MMHG),
  /** Respiratory rate in breaths per minute, 0 to 60. */
  rr: z.number().min(0).max(MAX_RR_PER_MIN),
  /** Body temperature in degrees Celsius (°C), 20 to 45. */
  temperatureC: z.number().min(MIN_TEMPERATURE_C).max(MAX_TEMPERATURE_C),
  /** Perfusion index of the pulse oximeter signal in percent (%), 0 to 20. */
  perfusionIndex: z.number().min(0).max(MAX_PERFUSION_INDEX_PERCENT),
  /** Carboxyhaemoglobin saturation in percent (%), 0 to 100. */
  cohb: z.number().min(0).max(MAX_PERCENT),
  /** Methaemoglobin saturation in percent (%), 0 to 100. */
  methb: z.number().min(0).max(MAX_PERCENT),
} as const;

/** A subset of the numeric vitals, each within its physiological bounds (used by `setVitals`). */
export const PartialNumericVitalsSchema = z.strictObject(NUMERIC_VITAL_SHAPE).partial();

/**
 * Current vital signs of the patient, already interpolated to the snapshot
 * time. `null` means the value is not available (for example no pulse for
 * SpO2). Units are given per field.
 */
export const VitalsSchema = z.strictObject({
  /** Heart rate in beats per minute (bpm), 0 to 300. */
  hr: NUMERIC_VITAL_SHAPE.hr.nullable(),
  /** Peripheral oxygen saturation in percent (%), 0 to 100. */
  spo2: NUMERIC_VITAL_SHAPE.spo2.nullable(),
  /** Systolic blood pressure in mmHg, 0 to 250. */
  systolic: NUMERIC_VITAL_SHAPE.systolic.nullable(),
  /** Diastolic blood pressure in mmHg, 0 to 150. */
  diastolic: NUMERIC_VITAL_SHAPE.diastolic.nullable(),
  /** Mean arterial pressure in mmHg, 0 to 250. */
  mean: NUMERIC_VITAL_SHAPE.mean.nullable(),
  /** End-tidal CO2 in mmHg, 0 to 100. */
  etco2: NUMERIC_VITAL_SHAPE.etco2.nullable(),
  /** Respiratory rate in breaths per minute, 0 to 60. */
  rr: NUMERIC_VITAL_SHAPE.rr.nullable(),
  /** Body temperature in degrees Celsius (°C), 20 to 45. */
  temperatureC: NUMERIC_VITAL_SHAPE.temperatureC.nullable(),
  /** Perfusion index in percent (%), 0 to 20. */
  perfusionIndex: NUMERIC_VITAL_SHAPE.perfusionIndex.nullable(),
  /** Carboxyhaemoglobin saturation in percent (%), 0 to 100. */
  cohb: NUMERIC_VITAL_SHAPE.cohb.nullable(),
  /** Methaemoglobin saturation in percent (%), 0 to 100. */
  methb: NUMERIC_VITAL_SHAPE.methb.nullable(),
});

/** A subset of the numeric vitals. */
export type PartialNumericVitals = z.infer<typeof PartialNumericVitalsSchema>;

/** Current vital signs of the patient. */
export type Vitals = z.infer<typeof VitalsSchema>;
