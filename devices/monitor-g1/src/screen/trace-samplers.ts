import type { SweepSampler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";
import {
  ECG_SAMPLE_RATE_HZ,
  PLETH_SAMPLE_RATE_HZ,
  WaveformError,
  sampleCapnogram,
  sampleEcg,
  samplePleth,
} from "@openresus/waveforms";
import type { PacingOverlay } from "@openresus/waveforms";

import type { TraceKind } from "./trace-config.js";

/**
 * The samplers of the three traces (G1-ECG-004, G1-ECG-008, G1-SPO-002, G1-CO2-002). Each reads the
 * latest patient snapshot at the moment a frame asks, so a change of the patient (a rhythm, a vital)
 * applies from the sweep position on and the trace goes on from there (G1-ECG-009). The device holds
 * no history of its own: the waveform engine is a closed form of the rhythm descriptor, its seed and
 * its start time (G1-PLT-001).
 */

/** Where a sampler reads the patient: a function that gives the latest snapshot, `undefined` before the first one. */
export type PatientReader = () => PatientSnapshot | undefined;

/** Where the ECG and the pleth sampler read the pacing overlay of the device's own pulses: `undefined` while it has delivered none. */
export type PacingReader = () => PacingOverlay | undefined;

/** A reader of the overlay for a trace without pacing. */
const NO_PACING: PacingReader = () => undefined;

/** Where the ECG sampler reads the session times of the shocks the device delivered, oldest first (G1-ECG-011). */
export type ShockReader = () => readonly number[];

/** A reader for a trace without shocks. */
const NO_SHOCKS: ShockReader = () => [];

/**
 * The perfusion index in percent that the pleth is sampled with. The device does not read the
 * perfusion index (G1-PLT-001), so the pleth is sampled at a fixed reference and divided by it: the
 * foot of a pulse is 0 and its peak is 1, whatever the patient's perfusion (G1-SPO-002).
 */
export const PLETH_REFERENCE_PERCENT = 1;

/** `count` samples of the baseline: a rhythm the engine refuses, or no patient yet. */
function flat(count: number): readonly number[] {
  return Array.from({ length: count }, () => 0);
}

/**
 * Runs a waveform query; a rhythm or vital the engine refuses has no trace, so the line stays on its
 * baseline instead of the screen failing.
 */
function guarded(
  run: (patient: PatientSnapshot) => readonly number[],
  read: PatientReader,
  count: number,
): readonly number[] {
  const patient = read();
  if (patient === undefined) {
    return flat(count);
  }
  try {
    return run(patient);
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // The engine refuses this descriptor: the line stays on its baseline (a missing trace, not a crash).
    return flat(count);
  }
}

/**
 * The sampler of the ECG: lead II of the snapshot rhythm in mV with no overlay but the pacing of the
 * device itself and the shocks it delivered (G1-ECG-004, G1-ECG-008, G1-ECG-011, G1-PAC-008,
 * OQ-2530). `Pads` and `II` draw the same signal. The overlay is read at every frame, so a pulse
 * the device delivers is drawn from its time on and the capture it was delivered with never changes
 * (G1-PAC-009).
 *
 * @param read - Gives the latest patient snapshot.
 * @param pacing - Gives the pacing overlay of the device's own pulses; none by default.
 * @param shocks - Gives the session times of the shocks the device delivered; none by default.
 * @returns The sampler at {@link ECG_SAMPLE_RATE_HZ}.
 */
export function createEcgSampler(
  read: PatientReader,
  pacing: PacingReader = NO_PACING,
  shocks: ShockReader = NO_SHOCKS,
): SweepSampler {
  return (t0Ms, count) =>
    guarded(
      (patient) => {
        const overlay = pacing();
        const shockTimesMs = shocks();
        return Array.from(
          sampleEcg({
            rhythm: patient.rhythm,
            lead: "II",
            t0Ms,
            count,
            sampleRateHz: ECG_SAMPLE_RATE_HZ,
            overlays: {
              ...(overlay === undefined ? {} : { pacing: overlay }),
              ...(shockTimesMs.length === 0 ? {} : { shocks: { shockTimesMs: [...shockTimesMs] } }),
            },
          }),
        );
      },
      read,
      count,
    );
}

/**
 * The sampler of the pleth: the waveform engine's pleth of the snapshot rhythm, scaled so that the
 * foot of a pulse is 0 and its peak is 1 (G1-SPO-002). While the device paces it gets the overlay of
 * the device's own pulses, so a captured paced complex makes a pulse and the pleth keeps in step with
 * `SpO₂` and `PR`; the heart contracts after an electrical capture (`mechanicalCapture`) exactly
 * when the snapshot says it is captured and has a pulse (`flags.pacingCaptured` and
 * `flags.pulsePresent`, physiology.md "Pacing capture tracking"), so no field beyond G1-PLT-001 is
 * read (OQ-2617).
 *
 * @param read - Gives the latest patient snapshot.
 * @param pacing - Gives the pacing overlay of the device's own pulses; none by default.
 * @returns The sampler at {@link PLETH_SAMPLE_RATE_HZ}.
 */
export function createPlethSampler(
  read: PatientReader,
  pacing: PacingReader = NO_PACING,
): SweepSampler {
  return (t0Ms, count) =>
    guarded(
      (patient) => {
        const overlay = pacing();
        const { pacingCaptured, pulsePresent } = patient.flags;
        return Array.from(
          samplePleth({
            rhythm: patient.rhythm,
            perfusionIndex: PLETH_REFERENCE_PERCENT,
            t0Ms,
            count,
            sampleRateHz: PLETH_SAMPLE_RATE_HZ,
            ...(overlay === undefined
              ? {}
              : {
                  pacing: {
                    ...overlay,
                    mechanicalCapture: pacingCaptured && pulsePresent,
                    pulsePresent,
                  },
                }),
          }),
          (value) => Math.min(Math.max(value / PLETH_REFERENCE_PERCENT, 0), 1),
        );
      },
      read,
      count,
    );
}

/**
 * The sampler of the capnogram in mmHg: the plateau from `etco2` and the breaths from `rr`
 * (G1-CO2-002). The vitals of the snapshot may be `null`, which gives no breaths.
 *
 * @param read - Gives the latest patient snapshot.
 * @param sampleRateHz - The rate of the sweep, which the sweep asks the samples on (see `trace-config.ts`).
 * @returns The sampler.
 */
export function createCapnogramSampler(read: PatientReader, sampleRateHz: number): SweepSampler {
  return (t0Ms, count) =>
    guarded(
      (patient) =>
        Array.from(
          sampleCapnogram({
            seed: patient.respiration.seed,
            startedAtMs: patient.respiration.startedAtMs,
            rr: patient.vitals.rr,
            etco2: patient.vitals.etco2,
            t0Ms,
            count,
            sampleRateHz,
          }),
        ),
      read,
      count,
    );
}

/**
 * The sampler of a trace.
 *
 * @param kind - The trace.
 * @param read - Gives the latest patient snapshot.
 * @param sampleRateHz - The rate of the sweep of the trace (see `sampleRateOf` in `trace-config.ts`).
 * @param pacing - Gives the pacing overlay the ECG and the pleth are drawn with; none by default.
 * @param shocks - Gives the session times of the shocks the ECG is drawn with; none by default.
 * @returns The sampler.
 */
export function samplerOf(
  kind: TraceKind,
  read: PatientReader,
  sampleRateHz: number,
  pacing: PacingReader = NO_PACING,
  shocks: ShockReader = NO_SHOCKS,
): SweepSampler {
  switch (kind) {
    case "ecg":
      return createEcgSampler(read, pacing, shocks);
    case "pleth":
      return createPlethSampler(read, pacing);
    case "capnogram":
      return createCapnogramSampler(read, sampleRateHz);
  }
}
