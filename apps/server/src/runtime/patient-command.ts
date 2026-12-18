import type { PatientCommand } from "@openresus/physiology";
import type { InstructorCommand } from "@openresus/protocol";

/** The instructor commands the patient model applies. */
const PATIENT_COMMAND_TYPES: ReadonlySet<string> = new Set([
  "setRhythm",
  "setVitals",
  "applyPreset",
  "setAttachment",
  "setFlags",
  "setPacingResponse",
  "setEcgPathology",
  "setHemodynamics",
]);

/**
 * Tells whether an instructor command changes the patient model. The other
 * commands (scenarios, medication, device setup, the end of the session) do
 * not change the patient in this runtime.
 *
 * @param command - A validated command.
 * @returns `true` for `setRhythm`, `setVitals`, `applyPreset`, `setAttachment`, `setFlags`, `setPacingResponse`, `setEcgPathology` and `setHemodynamics`.
 */
export function isPatientCommand(command: InstructorCommand): command is PatientCommand {
  return PATIENT_COMMAND_TYPES.has(command.type);
}
