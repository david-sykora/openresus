import type { PatientSnapshot } from "@openresus/protocol";

/** Generators of the arrest rhythms that a pacing pulse never turns into a pulse (PM-03). */
const NEVER_CAPTURES: ReadonlySet<string> = new Set([
  "fibrillation",
  "polymorphic-vt",
  "ventricular",
]);

/**
 * Whether the instructor can switch mechanical capture for the rhythm of the patient: not in
 * ventricular fibrillation, polymorphic VT and pulseless VT, where the server ignores the field
 * (PM-03).
 *
 * @param rhythm - The rhythm of the snapshot; `undefined` before the first one.
 * @returns `false` for a rhythm that never captures mechanically.
 */
export function canCaptureMechanically(rhythm: PatientSnapshot["rhythm"] | undefined): boolean {
  return (
    rhythm === undefined ||
    rhythm.category === "perfusing" ||
    !NEVER_CAPTURES.has(rhythm.generator.id)
  );
}
