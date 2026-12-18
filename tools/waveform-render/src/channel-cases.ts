import type { CapnogramSampleInput, PlethSampleInput, PulsePacing } from "@openresus/waveforms";

import { RENDER_SEED, rhythmById } from "./rhythms.js";

/** Length of a golden file and of a strip in milliseconds. */
export const CHANNEL_DURATION_MS = 10_000;

/** Samples of a pleth golden file: ten seconds at 100 Hz. */
export const PULSE_GOLDEN_SAMPLES = 1000;

/** Samples of a capnogram golden file: ten seconds at 20 Hz. */
export const CAPNOGRAM_GOLDEN_SAMPLES = 200;

/** Compression overlay of the CPR cases: 110 per minute at quality 0.8 (the model's default quality). */
export const CASE_CPR = { rateCpm: 110, quality: 0.8 } as const;

/** Pace pulses of the pacing case: one per second from 0.5 s, 80 mA against a threshold of 70 mA, with mechanical capture. */
export const CASE_PACING: PulsePacing = {
  pulseTimesMs: Array.from({ length: 10 }, (_, index) => 500 + index * 1000),
  currentMa: 80,
  captureThresholdMa: 70,
  mechanicalCapture: true,
};

/** A named query of one channel. */
export interface ChannelCase<TInput> {
  readonly name: string;
  readonly input: TInput;
}

/** Vital values the cases use (the model's defaults for "Normal" and for cardiac arrest). */
const NORMAL = { perfusionIndex: 2, rr: 16, etco2: 38 } as const;

/**
 * The pleth cases: a normal sinus rhythm, a rhythm without a pulse (PEA: the
 * ECG shows complexes, the pleth is flat), CPR on ventricular fibrillation
 * and pacing with mechanical capture on asystole.
 *
 * @returns The cases.
 */
export function plethCases(): readonly ChannelCase<PlethSampleInput>[] {
  const base = { t0Ms: 0, count: PULSE_GOLDEN_SAMPLES } as const;
  return [
    {
      name: "normal",
      input: { ...base, rhythm: rhythmById("sinus", 0), perfusionIndex: NORMAL.perfusionIndex },
    },
    {
      name: "no-pulse",
      input: { ...base, rhythm: rhythmById("pea", 0), perfusionIndex: NORMAL.perfusionIndex },
    },
    {
      name: "cpr",
      input: { ...base, rhythm: rhythmById("vf", 0), perfusionIndex: null, cpr: CASE_CPR },
    },
    {
      name: "paced-capture",
      input: {
        ...base,
        rhythm: rhythmById("asystole", 0),
        perfusionIndex: NORMAL.perfusionIndex,
        pacing: CASE_PACING,
      },
    },
  ];
}

/**
 * The capnogram cases: normal breathing, no pulse (nothing is exhaled), CPR
 * with ventilation and CPR without ventilation. During CPR EtCO2 is
 * `10 + 10 * quality` mmHg, as the patient model gives it.
 *
 * @returns The cases.
 */
export function capnogramCases(): readonly ChannelCase<CapnogramSampleInput>[] {
  const base = {
    seed: RENDER_SEED,
    startedAtMs: 0,
    t0Ms: 0,
    count: CAPNOGRAM_GOLDEN_SAMPLES,
  } as const;
  const cprEtco2 = 10 + 10 * CASE_CPR.quality;
  return [
    { name: "normal", input: { ...base, rr: NORMAL.rr, etco2: NORMAL.etco2 } },
    { name: "no-pulse", input: { ...base, rr: 0, etco2: 0 } },
    { name: "cpr", input: { ...base, rr: 10, etco2: cprEtco2, cpr: CASE_CPR } },
    { name: "cpr-no-ventilation", input: { ...base, rr: 0, etco2: cprEtco2, cpr: CASE_CPR } },
  ];
}
