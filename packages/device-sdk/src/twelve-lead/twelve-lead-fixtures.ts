import { NO_ECG_PATHOLOGY, EcgPathologySchema, PatientRhythmSchema } from "@openresus/protocol";
import type { EcgPathology, PatientRhythm } from "@openresus/protocol";

import { createSignalHistory } from "./signal-history.js";

import type { SignalHistory, SignalHistoryOptions } from "./signal-history.js";
import type { TwelveLeadInputs, TwelveLeadSignal } from "./twelve-lead-types.js";

/**
 * Builders of rhythms, inputs and histories shared by the tests and the dev-route records
 * (`fixture-records.ts`). They use fixed seeds and no clock (TE-03, TE-04).
 */

/** Fixed seed of the rhythms (TE-04). */
export const FIXTURE_RHYTHM_SEED = 20_261_022;

/** The options of a history for tests: 60 s, 50 Hz mains. */
export const FIXTURE_HISTORY_OPTIONS: SignalHistoryOptions = {
  retentionMs: 60_000,
  mainsHz: 50,
  cprRateCpm: 110,
  motionIntensity: 0.5,
  mainsAmplitudeMv: 0.05,
};

/**
 * A sinus rhythm with a normal narrow complex.
 *
 * @param rateBpm - The rate in beats per minute.
 * @param startedAtMs - Session time the rhythm started.
 * @returns The rhythm.
 */
export function sinusRhythm(rateBpm: number, startedAtMs = 0): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "sinus",
    category: "perfusing",
    generator: {
      id: "sinus",
      params: { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: "normal" },
    },
    rateBpm,
    amplitudeMv: 1,
    seed: FIXTURE_RHYTHM_SEED,
    startedAtMs,
    shockAdvisory: { peakToPeakMv: 1.2, rateBpm, qrsMs: 90, pulseless: false },
  });
}

/**
 * A ventricular tachycardia (wide complexes).
 *
 * @param rateBpm - The rate in beats per minute.
 * @param startedAtMs - Session time the rhythm started.
 * @returns The rhythm.
 */
export function ventricularRhythm(rateBpm: number, startedAtMs = 0): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "vt",
    category: "nonPerfusing",
    generator: { id: "ventricular", params: { qrsMs: 180, rateVariability: 0 } },
    rateBpm,
    amplitudeMv: 1,
    seed: FIXTURE_RHYTHM_SEED,
    startedAtMs,
    shockAdvisory: { peakToPeakMv: 1.2, rateBpm, qrsMs: 180, pulseless: true },
  });
}

/** A rhythm the waveform engine cannot schedule: a generator without a rate. */
export function unschedulableRhythm(): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "sinus",
    category: "perfusing",
    generator: {
      id: "sinus",
      params: { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: "normal" },
    },
    rateBpm: null,
    amplitudeMv: 1,
    seed: FIXTURE_RHYTHM_SEED,
    startedAtMs: 0,
    shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 0, qrsMs: 90, pulseless: false },
  });
}

/**
 * The inferior STEMI pattern in the acute stage at the default ST value.
 *
 * @param sinceMs - Session time of the change.
 * @returns The pathology.
 */
export function inferiorStemi(sinceMs = 0): EcgPathology {
  return EcgPathologySchema.parse({
    preset: "stemiInferiorRca",
    stMm: 2,
    stage: "acute",
    sinceMs,
    previous: { preset: "none", stMm: null, stage: null },
  });
}

/**
 * Quiet inputs: the rhythm, no pathology, no compressions, no artefacts, a 12-lead cable with no electrode off.
 *
 * @param rhythm - The rhythm.
 * @returns The inputs.
 */
export function quietInputs(rhythm: PatientRhythm): TwelveLeadInputs {
  return {
    rhythm,
    ecgPathology: NO_ECG_PATHOLOGY,
    cpr: { inProgress: false, quality: 0 },
    motion: false,
    ecgNoise: false,
    ecgLeads: { set: "twelveLead", off: [] },
  };
}

/**
 * A history that has the inputs from 0 ms on, and the signal of the window frozen from it.
 *
 * @param feed - Adds what the test needs to the history before it is frozen.
 * @param windowStartMs - Start of the window; 20 000 ms when omitted.
 * @returns The frozen signal.
 */
export function frozenSignal(
  feed: (history: SignalHistory) => void,
  windowStartMs = 20_000,
): TwelveLeadSignal {
  const history = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
  feed(history);
  return history.freeze(windowStartMs);
}

/**
 * The signal of a window in which one set of inputs is in force from 0 ms on.
 *
 * @param inputs - The inputs.
 * @returns The frozen signal of the window from 20 000 ms.
 */
export function steadySignal(inputs: TwelveLeadInputs): TwelveLeadSignal {
  return frozenSignal((history) => {
    history.applyInputs(0, inputs);
  });
}
