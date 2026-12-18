import { applyCommand, createPatientState, respirationSeed } from "@openresus/physiology";
import type { PatientContext, PatientState, VitalValues } from "@openresus/physiology";
import { NO_ECG_PATHOLOGY, PresetIdSchema } from "@openresus/protocol";
import type { Attachments, PacedVitals, PacingResponse, SessionTimeMs } from "@openresus/protocol";

import { PatientRuntimeError } from "./patient-runtime-error.js";

/** The preset every patient starts from. */
const INITIAL_PRESET_ID = PresetIdSchema.parse("normal");

/**
 * Vitals the starting patient has before the initial preset applies. The
 * preset states heart rate, SpO2, EtCO2, respiratory rate and blood pressure;
 * temperature, perfusion index, COHb and MetHb are in no document, so these
 * values are the model's fixture values (resting adult; open question OQ-116
 * of `docs/devices/monitor-l15/open-questions.md`).
 */
const STARTING_VITALS: VitalValues = {
  hr: 80,
  spo2: 98,
  systolic: 120,
  diastolic: 80,
  mean: 93,
  etco2: 38,
  rr: 16,
  temperatureC: 36.8,
  perfusionIndex: 4,
  cohb: 1,
  methb: 1,
};

/** Nothing is attached to the starting patient. */
const NOTHING_ATTACHED: Attachments = {
  pads: false,
  spo2Probe: false,
  nibpCuff: false,
  co2Line: false,
  tempProbe: false,
  ecgLeads: { set: "none", off: [] },
};

/**
 * Vitals of the starting patient while a paced beat gives a pulse (PM-03): 90/55 mmHg and 94 %.
 * An author-tunable default.
 */
const PACED_VITALS: PacedVitals = { systolic: 90, diastolic: 55, spo2: 94 };

/**
 * How the starting patient responds to pacing (a capture threshold of 70 mA,
 * mechanical capture and the paced vitals above); no document states it, so it
 * is the model's fixture value (open question OQ-116 of the monitor-l15 notes).
 */
const PACING_RESPONSE: PacingResponse = {
  captureThresholdMa: 70,
  mechanicalCapture: true,
  pacedVitals: PACED_VITALS,
};

/**
 * Creates the patient a session starts with: the `normal` preset of the
 * catalogue applied at once, nothing attached, no flag set, no ECG pathology. The rhythm seed and
 * the breath schedule seed come from the context's generator.
 *
 * @param context - Catalogue, session clock (at `atMs`) and the patient's generator.
 * @param atMs - Session time at which the patient starts.
 * @returns The first state.
 * @throws {PatientRuntimeError} `MISSING_INITIAL_PRESET` when the catalogue has no `normal`
 *   preset with a rhythm.
 */
export function createInitialPatient(context: PatientContext, atMs: SessionTimeMs): PatientState {
  const preset = context.catalogue.preset(INITIAL_PRESET_ID);
  const rhythm =
    preset?.rhythmId === undefined ? undefined : context.catalogue.rhythm(preset.rhythmId);
  if (rhythm === undefined) {
    throw new PatientRuntimeError(
      "MISSING_INITIAL_PRESET",
      `The catalogue needs the preset '${INITIAL_PRESET_ID}' with a rhythm`,
    );
  }
  const starting = createPatientState({
    rhythm,
    seed: 0,
    respirationSeed: respirationSeed(context.rng, 0),
    atMs,
    vitals: STARTING_VITALS,
    attachments: NOTHING_ATTACHED,
    pacingResponse: PACING_RESPONSE,
    ecgPathology: NO_ECG_PATHOLOGY,
  });
  return applyCommand(
    starting,
    { type: "applyPreset", presetId: INITIAL_PRESET_ID, transitionMs: 0 },
    context,
  );
}
