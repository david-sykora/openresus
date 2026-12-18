/**
 * Exports of the schemas of the patient's pacing response: how it is stated in the snapshot and how
 * the `setPacingResponse` command changes it (PM-03, PM-06). The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export { MAX_PACING_CURRENT_MA, PacedVitalsSchema, PacingResponseSchema } from "./attachments.js";
export type { PacedVitals, PacingResponse } from "./attachments.js";
export {
  CheckedSetPacingResponsePayloadSchema,
  PACING_RESPONSE_CHANGE_MESSAGE,
  SetPacingResponsePayloadSchema,
  hasPacingResponseChange,
} from "./instructor-command.js";
export type { SetPacingResponsePayload } from "./instructor-command.js";
