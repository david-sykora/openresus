import type { PatientRhythm, PatientSnapshot } from "@openresus/protocol";

/**
 * The shock advisory analysis of the AED mode (06-aed, "Shock advisory analysis (decision)",
 * L15-AED-040 to L15-AED-046): a pure function of the rhythm descriptor. It decides from the ECG
 * only, as a real analysis does: whether the patient has a pulse changes nothing, so a fast, wide
 * VT with a pulse is advised too. It reads the descriptor of the patient snapshot only; the device
 * never imports the physiology.
 */

/** Peak-to-peak amplitude in mV from which a ventricular fibrillation is coarse (L15-AED-040). */
export const COARSE_VF_MIN_MV = 0.2;

/** Peak-to-peak amplitude in mV from which a ventricular fibrillation is at least fine; below it the signal is asystole (L15-AED-042, L15-AED-043). */
export const FINE_VF_MIN_MV = 0.08;

/** Lowest rate in beats per minute of a shockable ventricular tachycardia (L15-AED-041). */
export const SHOCKABLE_VT_MIN_RATE_BPM = 120;

/** Shortest QRS duration in milliseconds of a shockable ventricular tachycardia (L15-AED-041). */
export const SHOCKABLE_VT_MIN_QRS_MS = 160;

/**
 * What the instructor lets the next shock advisory analysis decide (L15-AED-045): `shock` or
 * `noShock` for the next decision only, `auto` to leave it to the rhythm.
 */
export type DecisionOverride = "shock" | "noShock" | "auto";

/** How the shock advisory analysis sees a rhythm. */
export type RhythmClass = "shockable" | "intermediate" | "nonShockable";

/** What the decision rests on; the overrides are `override`. */
export type DecisionBasis = RhythmClass | "override";

/** The scenario setting for the intermediate rhythms (L15-AED-043, OQ-040). */
export interface DecisionSettings {
  /** The decision for fine VF and for the VT that does not meet the criteria of L15-AED-041. */
  readonly intermediate: "shock" | "noShock";
}

/** The default scenario setting: intermediate rhythms give no shock (L15-AED-043, OQ-040). */
export const DEFAULT_DECISION_SETTINGS: DecisionSettings = { intermediate: "noShock" };

/** The result of one shock advisory analysis. */
export interface ShockDecision {
  /** Whether a shock is advised. */
  readonly shock: boolean;
  /** What the decision rests on. */
  readonly basis: DecisionBasis;
  /** The one-shot override was used and must be cleared (L15-AED-045). */
  readonly overrideConsumed: boolean;
}

/** The generators that draw a ventricular fibrillation. */
const FIBRILLATION_GENERATOR = "fibrillation";

/** The generators that draw a ventricular tachycardia. */
const VENTRICULAR_GENERATORS: readonly string[] = ["ventricular", "polymorphic-vt"];

/** The slow ventricular escape rhythm of the catalogue, which L15-AED-042 lists as not shockable. */
const ESCAPE_RHYTHM = "idioventricular";

/** L15-AED-040, L15-AED-043: the class of a ventricular fibrillation by its amplitude. */
function fibrillationClass(peakToPeakMv: number): RhythmClass {
  if (peakToPeakMv >= COARSE_VF_MIN_MV) {
    return "shockable";
  }
  return peakToPeakMv >= FINE_VF_MIN_MV ? "intermediate" : "nonShockable";
}

/**
 * Classifies a rhythm (L15-AED-040 to L15-AED-044, OQ-047). Pacemaker spikes are not part of the
 * descriptor and so never change the class (L15-AED-046).
 *
 * @param rhythm - The rhythm of the patient with its shock advisory descriptor.
 * @returns `shockable` for coarse VF and for a fast, wide VT, with or without a pulse;
 *   `intermediate` for fine VF and for the other VT; `nonShockable` for everything else.
 */
export function classifyRhythm(rhythm: PatientRhythm): RhythmClass {
  const { peakToPeakMv, rateBpm, qrsMs } = rhythm.shockAdvisory;
  if (rhythm.generator.id === FIBRILLATION_GENERATOR) {
    return fibrillationClass(peakToPeakMv);
  }
  if (!VENTRICULAR_GENERATORS.includes(rhythm.generator.id) || rhythm.id === ESCAPE_RHYTHM) {
    return "nonShockable";
  }
  const meetsCriteria = rateBpm >= SHOCKABLE_VT_MIN_RATE_BPM && qrsMs >= SHOCKABLE_VT_MIN_QRS_MS;
  return meetsCriteria ? "shockable" : "intermediate";
}

/** The decision of an instructor override. */
function overridden(override: "shock" | "noShock"): ShockDecision {
  return { shock: override === "shock", basis: "override", overrideConsumed: true };
}

/**
 * The shock advisory decision (L15-AED-040 to L15-AED-046).
 *
 * @param rhythm - The rhythm of the patient.
 * @param _patient - The patient snapshot; the decision does not depend on it.
 * @param settings - The scenario setting for the intermediate rhythms.
 * @param override - The one-shot override of the instructor; `auto` leaves the decision to the rhythm (L15-AED-045).
 * @returns The decision and whether the override was used.
 */
export function decideShock(
  rhythm: PatientRhythm,
  _patient: PatientSnapshot,
  settings: DecisionSettings,
  override: DecisionOverride,
): ShockDecision {
  if (override !== "auto") {
    return overridden(override);
  }
  const rhythmClass = classifyRhythm(rhythm);
  const shock =
    rhythmClass === "shockable" ||
    (rhythmClass === "intermediate" && settings.intermediate === "shock");
  return { shock, basis: rhythmClass, overrideConsumed: false };
}

/**
 * Whether VF/VT surveillance of the advisory monitoring sees a shockable rhythm now (L15-AED-072):
 * the decision of the analysis without any override.
 *
 * @param patient - The patient snapshot.
 * @param settings - The scenario setting for the intermediate rhythms.
 * @returns `true` when the analysis would advise a shock.
 */
export function isShockable(patient: PatientSnapshot, settings: DecisionSettings): boolean {
  return decideShock(patient.rhythm, patient, settings, "auto").shock;
}
