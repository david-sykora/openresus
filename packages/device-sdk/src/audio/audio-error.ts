import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of an {@link AudioError}.
 *
 * - `INVALID_TONE`: a tone definition breaks a rule (empty segments, non-positive frequency or duration, bad repeat, bad gain).
 * - `INVALID_VOLUME`: a volume is outside 0 to 1.
 * - `INVALID_SAMPLE_OPTIONS`: sample options have an empty ID or a volume outside 0 to 1.
 * - `CONTEXT_UNAVAILABLE`: the audio context could not be created or resumed.
 * - `SAMPLE_LOAD_FAILED`: a sample file could not be fetched or decoded.
 */
export type AudioErrorCode =
  | "INVALID_TONE"
  | "INVALID_VOLUME"
  | "INVALID_SAMPLE_OPTIONS"
  | "CONTEXT_UNAVAILABLE"
  | "SAMPLE_LOAD_FAILED";

/** Error of the audio service. Branch on {@link AudioError.code}, never on the message. */
export class AudioError extends AppError<AudioErrorCode> {}
