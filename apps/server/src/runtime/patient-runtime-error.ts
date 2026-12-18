import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link PatientRuntimeError}: `MISSING_INITIAL_PRESET`
 * means the catalogue has no usable preset for the first state of a patient.
 */
export type PatientRuntimeErrorCode = "MISSING_INITIAL_PRESET";

/** The patient runtime cannot start because the catalogue lacks what it needs. */
export class PatientRuntimeError extends AppError<PatientRuntimeErrorCode> {}
