import type { PatientSnapshot } from "@openresus/protocol";

/** The class of the rhythm for the derived arrhythmia alarms (B8-ALM-060, B8-ALM-061). */
export type RhythmClass = "asystole" | "chaotic" | "ventricularTachycardia" | "none";

/**
 * A ventricular rhythm above this rate in beats per minute is a ventricular tachycardia; at this
 * rate or below it raises no arrhythmia alarm (B8-ALM-061, OQ-1261).
 */
export const VTACH_ABOVE_BPM = 100;

/**
 * The class of the rhythm of the patient snapshot (B8-ALM-060, B8-ALM-061, B8-ALM-065, B8-ALM-066):
 * generator `asystole` is asystole; `fibrillation` and `polymorphic-vt` are a chaotic ventricular
 * rhythm; `ventricular` above 100 /min is a ventricular tachycardia; every other rhythm is none.
 * The noise and motion flags and the shock advisory descriptor are not read, and neither is the
 * physiology catalogue.
 *
 * @param patient - The latest patient snapshot, or `undefined` before the first one.
 * @returns The class.
 */
export function rhythmClassOf(patient: PatientSnapshot | undefined): RhythmClass {
  if (patient === undefined) {
    return "none";
  }
  const { generator, rateBpm } = patient.rhythm;
  switch (generator.id) {
    case "asystole":
      return "asystole";
    case "fibrillation":
    case "polymorphic-vt":
      return "chaotic";
    case "ventricular":
      return rateBpm !== null && rateBpm > VTACH_ABOVE_BPM ? "ventricularTachycardia" : "none";
    default:
      return "none";
  }
}
