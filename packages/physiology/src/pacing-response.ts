import type { PacingResponse, PatientRhythm, SetPacingResponsePayload } from "@openresus/protocol";

import type { PatientState } from "./patient-state.js";

/** Generators of the rhythms whose ventricles fibrillate or beat too fast to follow a pacing pulse. */
const NO_CAPTURE_GENERATORS: ReadonlySet<string> = new Set([
  "fibrillation",
  "polymorphic-vt",
  "ventricular",
]);

/**
 * What the rhythm lets a paced beat do (PM-03): `response` follows the pacing response of the
 * patient, `switchedOn` gives a pulse only after the instructor switched mechanical capture on
 * during this rhythm, `never` gives none.
 */
export type MechanicalCaptureRule = "response" | "switchedOn" | "never";

/**
 * The rule of mechanical capture for a rhythm (PM-03): a perfusing rhythm follows the pacing
 * response; ventricular fibrillation, polymorphic VT and pulseless VT never capture mechanically;
 * asystole and PEA do so only when it is switched on.
 *
 * @param rhythm - The rhythm.
 * @returns The rule.
 */
export function mechanicalCaptureRule(rhythm: PatientRhythm): MechanicalCaptureRule {
  if (rhythm.category === "perfusing") {
    return "response";
  }
  return NO_CAPTURE_GENERATORS.has(rhythm.generator.id) ? "never" : "switchedOn";
}

/**
 * The pacing response that applies to the rhythm of the patient now, which the snapshot shows: the
 * stored one with the mechanical capture the rhythm allows (PM-03).
 *
 * @param state - The patient state.
 * @returns The pacing response.
 */
export function currentPacingResponse(state: PatientState): PacingResponse {
  switch (mechanicalCaptureRule(state.rhythm)) {
    case "response":
      return state.pacingResponse;
    case "switchedOn":
      return { ...state.pacingResponse, mechanicalCapture: state.arrestMechanicalCapture };
    case "never":
      return { ...state.pacingResponse, mechanicalCapture: false };
  }
}

/**
 * Applies a `setPacingResponse` command: replaces the fields it gives and keeps the others
 * (PM-06). `pacedVitals` is replaced as a whole. The stored `mechanicalCapture` applies to
 * perfusing rhythms and changes only during one (PM-03): during asystole and PEA the command
 * switches the capture of that rhythm only, and in a rhythm that never captures mechanically the
 * field is ignored.
 *
 * @param state - The patient state.
 * @param changes - The fields to change; an absent field stays.
 * @returns The state with the new pacing response.
 */
export function changePacingResponse(
  state: PatientState,
  changes: SetPacingResponsePayload,
): PatientState {
  const { pacingResponse: response } = state;
  const rule = mechanicalCaptureRule(state.rhythm);
  return {
    ...state,
    pacingResponse: {
      captureThresholdMa: changes.captureThresholdMa ?? response.captureThresholdMa,
      mechanicalCapture:
        rule === "response"
          ? (changes.mechanicalCapture ?? response.mechanicalCapture)
          : response.mechanicalCapture,
      pacedVitals: changes.pacedVitals ?? response.pacedVitals,
    },
    arrestMechanicalCapture:
      rule === "switchedOn"
        ? (changes.mechanicalCapture ?? state.arrestMechanicalCapture)
        : state.arrestMechanicalCapture,
  };
}
