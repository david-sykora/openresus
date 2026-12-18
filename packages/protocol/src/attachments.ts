import { z } from "zod";

import { NUMERIC_VITAL_SHAPE } from "./vitals.js";

/** Highest pacing current in milliamperes (mA) a device can deliver and a patient threshold can state. */
export const MAX_PACING_CURRENT_MA = 200;

/** Number of electrode identifiers; an electrode can be listed as off only once. */
const ELECTRODE_COUNT = 11;

/**
 * Identifier of an ECG electrode: the limb electrodes `RA`, `LA`, `RL`, `LL`,
 * the single chest electrode `V` of a 5-wire cable and the 12-lead chest
 * electrodes `V1` to `V6`.
 */
export const ElectrodeIdSchema = z.enum([
  "RA",
  "LA",
  "RL",
  "LL",
  "V",
  "V1",
  "V2",
  "V3",
  "V4",
  "V5",
  "V6",
]);

/**
 * Which ECG cable is connected to the patient: `none`, a 3-wire limb cable
 * (`limb3`), a 5-wire limb cable (`limb5`) or a 12-lead cable (`twelveLead`).
 */
export const EcgLeadSetSchema = z.enum(["none", "limb3", "limb5", "twelveLead"]);

/**
 * The ECG leads attached to the patient: the connected cable and the
 * electrodes of it that are currently off (fallen off or not applied). Each
 * electrode appears at most once.
 */
export const EcgLeadsSchema = z.strictObject({
  /** The connected cable. */
  set: EcgLeadSetSchema,
  /** Electrodes of the cable that are off the patient. */
  off: z
    .array(ElectrodeIdSchema)
    .max(ELECTRODE_COUNT)
    .refine((electrodes) => new Set(electrodes).size === electrodes.length, {
      message: "electrodes must be unique",
    }),
});

/**
 * What is attached to the patient: therapy pads, pulse oximeter probe,
 * non-invasive blood pressure cuff, CO2 sampling line, the temperature probe
 * and the ECG leads.
 */
export const AttachmentsSchema = z.strictObject({
  /** Therapy pads are applied. */
  pads: z.boolean(),
  /** The pulse oximeter probe is attached. */
  spo2Probe: z.boolean(),
  /** The blood pressure cuff is on the patient. */
  nibpCuff: z.boolean(),
  /** The CO2 sampling line is attached. */
  co2Line: z.boolean(),
  /** The temperature probe is attached. */
  tempProbe: z.boolean(),
  /** The ECG cable and the electrodes that are off. */
  ecgLeads: EcgLeadsSchema,
});

/**
 * Patient conditions that are not vital signs. `pulsePresent` and `pacingCaptured` are derived by
 * the server from the rhythm, the blood pressure and the pacing.
 */
export const FlagsSchema = z.strictObject({
  /** Chest compressions are in progress. */
  cprInProgress: z.boolean(),
  /** Quality of the compressions, 0 (poor) to 1 (ideal). */
  cprQuality: z.number().min(0).max(1),
  /** The patient is moving (motion artefact). */
  motion: z.boolean(),
  /** Electrical noise is present on the ECG. */
  ecgNoise: z.boolean(),
  /**
   * The instructor forces SpO2 and blood pressure to be measurable although the systolic pressure
   * is below the pulse threshold. Only a perfusing rhythm has an effect.
   */
  forceMeasurable: z.boolean(),
  /** The patient has a palpable pulse. */
  pulsePresent: z.boolean(),
  /**
   * The pacing pulses capture the heart (electrical capture): `true` exactly when the pacing rule
   * of the server holds, see `isPacingCaptured` in `@openresus/physiology`.
   */
  pacingCaptured: z.boolean(),
});

/**
 * The vitals a patient has while a paced beat gives a pulse: systolic and diastolic pressure in
 * mmHg and SpO2 in percent (%), within the bounds of the vitals of the same name. The mean
 * pressure is `round((systolic + 2 * diastolic) / 3)`.
 */
export const PacedVitalsSchema = z.strictObject({
  /** Systolic blood pressure in mmHg, 0 to 250. */
  systolic: NUMERIC_VITAL_SHAPE.systolic,
  /** Diastolic blood pressure in mmHg, 0 to 150. */
  diastolic: NUMERIC_VITAL_SHAPE.diastolic,
  /** Peripheral oxygen saturation in percent (%), 0 to 100. */
  spo2: NUMERIC_VITAL_SHAPE.spo2,
});

/**
 * How the patient responds to pacing: the current in milliamperes (mA) from
 * which the pacing pulses capture the heart, whether a captured beat also
 * produces a pulse, and the vitals the patient has then (PM-03).
 */
export const PacingResponseSchema = z.strictObject({
  /** Capture threshold in milliamperes (mA), 0 to 200. */
  captureThresholdMa: z.number().min(0).max(MAX_PACING_CURRENT_MA),
  /** Whether electrical capture produces mechanical capture (a pulse). */
  mechanicalCapture: z.boolean(),
  /** The vitals of a patient whose paced beats give a pulse (see {@link PacedVitalsSchema}). */
  pacedVitals: PacedVitalsSchema,
});

/** Identifier of an ECG electrode. */
export type ElectrodeId = z.infer<typeof ElectrodeIdSchema>;

/** Connected ECG cable. */
export type EcgLeadSet = z.infer<typeof EcgLeadSetSchema>;

/** ECG cable and electrodes that are off. */
export type EcgLeads = z.infer<typeof EcgLeadsSchema>;

/** Everything attached to the patient. */
export type Attachments = z.infer<typeof AttachmentsSchema>;

/** Patient flags. */
export type Flags = z.infer<typeof FlagsSchema>;

/** The vitals of a patient whose paced beats give a pulse. */
export type PacedVitals = z.infer<typeof PacedVitalsSchema>;

/** Patient response to pacing. */
export type PacingResponse = z.infer<typeof PacingResponseSchema>;
