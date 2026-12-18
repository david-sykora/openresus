import type { Rng } from "@openresus/kernel";

import {
  TWELVE_LEAD_DEFAULT_AGE_YEARS,
  TWELVE_LEAD_MAX_AGE_YEARS,
  TWELVE_LEAD_MIN_AGE_YEARS,
} from "./twelve-lead-constants.js";

/** The sex of the patient of a 12-lead as the prompt gives it (L15-L12-003). */
export type PatientSex = "female" | "male";

/** The sex a prompt that is passed without a value takes (L15-L12-003, OQ-366). */
export const TWELVE_LEAD_DEFAULT_SEX: PatientSex = "male";

/** The prompt that fades out, and when it began to fade (L15-L12-003, UI14). */
export interface PromptFade {
  readonly prompt: "age" | "sex";
  /** Clock time in milliseconds at which the prompt began to fade out. */
  readonly sinceMs: number;
}

/** What the acquisition region remembers (13-statechart, region `acquisition`, context). */
export interface TwelveLeadContext {
  /** The age of the patient record in years; 50 when none was entered (L15-L12-003). */
  readonly patientAge: number;
  /** The sex of the patient record; male when none was entered. */
  readonly patientSex: PatientSex;
  /** The age was entered (false marks it as default in the record). */
  readonly ageEntered: boolean;
  /** The sex was entered (false marks it as default in the record). */
  readonly sexEntered: boolean;
  /** Both prompts were passed in this patient record: later 12-leads skip them (AQ04, OQ-366). */
  readonly stored: boolean;
  /** The age the open age prompt shows; `undefined` while it shows `---`. */
  readonly shownAge: number | undefined;
  /** The sex the open sex prompt shows; `undefined` while it shows `---`. */
  readonly shownSex: PatientSex | undefined;
  /** Clock time in milliseconds at which the open prompt began to fade in; `undefined` while none is open. */
  readonly promptSinceMs: number | undefined;
  /** The prompt that fades out now; `undefined` when none did. */
  readonly fade: PromptFade | undefined;
  /** The number of 12-leads completed in this patient record (`12-Lead <n>`). */
  readonly twelveLeadCount: number;
  /** The noisy data were accepted with 12-LEAD (AQ12); not shown in the view. */
  readonly noiseAccepted: boolean;
  /** Clock time in milliseconds at which the window of the record ends: when `Analyzing 12-Lead` starts (L15-L12-015, OQ-360). */
  readonly windowEndMs: number;
  /** The random source of the record ids, a fork of the device `Rng` (AQ15). */
  readonly idRng: Rng;
}

/**
 * The 12-lead context of a device that has not acquired a 12-lead.
 *
 * @param idRng - The random source of the record ids: a fork of the device `Rng` (AQ15).
 * @returns The first context.
 */
export function initialTwelveLead(idRng: Rng): TwelveLeadContext {
  return {
    patientAge: TWELVE_LEAD_DEFAULT_AGE_YEARS,
    patientSex: TWELVE_LEAD_DEFAULT_SEX,
    ageEntered: false,
    sexEntered: false,
    stored: false,
    shownAge: undefined,
    shownSex: undefined,
    promptSinceMs: undefined,
    fade: undefined,
    twelveLeadCount: 0,
    noiseAccepted: false,
    windowEndMs: 0,
    idRng,
  };
}

/**
 * What a new patient record keeps of the 12-lead context (TOP02, L15-L12-003): nothing of the
 * stored age and sex or of the record count; the random source goes on.
 *
 * @param context - The 12-lead context now.
 * @returns The context of the new patient record.
 */
export function freshPatientRecord(context: TwelveLeadContext): TwelveLeadContext {
  return initialTwelveLead(context.idRng);
}

/**
 * What a power off leaves of the 12-lead context (TOP11, TOP12): the values of the patient record
 * stay for a power on within 30 s (TOP01); the prompts, their fade and the window go.
 *
 * @param context - The 12-lead context now.
 * @returns The context of the device that is off.
 */
export function afterPowerOff(context: TwelveLeadContext): TwelveLeadContext {
  return {
    ...context,
    shownAge: undefined,
    shownSex: undefined,
    promptSinceMs: undefined,
    fade: undefined,
    noiseAccepted: false,
    windowEndMs: 0,
  };
}

/**
 * The age after one detent of the speed dial (AQ05, OQ-080): the first detent in either direction
 * shows 50, then each detent changes it by 1 within 0 to 120.
 *
 * @param shown - The age shown now; `undefined` for `---`.
 * @param delta - The direction of the detent.
 * @returns The age to show.
 */
export function turnedAge(shown: number | undefined, delta: -1 | 1): number {
  if (shown === undefined) {
    return TWELVE_LEAD_DEFAULT_AGE_YEARS;
  }
  return Math.min(TWELVE_LEAD_MAX_AGE_YEARS, Math.max(TWELVE_LEAD_MIN_AGE_YEARS, shown + delta));
}

/**
 * The sex after one detent of the speed dial (AQ08, OQ-368): the first detent gives `Female`, each
 * further detent in either direction changes between `Female` and `Male`; `---` does not return.
 *
 * @param shown - The sex shown now; `undefined` for `---`.
 * @returns The sex to show.
 */
export function turnedSex(shown: PatientSex | undefined): PatientSex {
  if (shown === undefined) {
    return "female";
  }
  return shown === "female" ? "male" : "female";
}
