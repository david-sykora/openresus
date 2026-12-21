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
import type { CprOverlay, EcgOverlays, PacingOverlay } from "@openresus/waveforms";

import { FILTER_20HZ_CUTOFF_HZ } from "../monitoring/ecg-display.js";
import { curveEcgInputOf } from "./curve-ecg-input.js";
import { PX_PER_MM } from "./geometry.js";

import type { CurveView } from "./curve-view.js";

/** The samplers read the patient at the moment a frame asks, so the sweep never redraws for a new snapshot. */
export type PatientSource = () => PatientSnapshot | undefined;

/** The pacing overlay of the pacer at the moment a frame asks; `undefined` before its first pulse (C3-PAC-038). */
export type PacingSource = () => PacingOverlay | undefined;

/** The source for a sweep that draws no pacing. */
export const NO_PACING: PacingSource = () => undefined;

/** The clock times of the shocks the device delivered at the moment a frame asks, oldest first (C3-ECG-036). */
export type ShockSource = () => readonly number[];

/** The source for a sweep that draws no shock. */
export const NO_SHOCKS: ShockSource = () => [];

/** The 3 dB point of a moving average of N samples is this factor times the sample rate divided by N. */
export const MOVING_AVERAGE_3DB = 0.443;

/** The ECG is sampled at 250 Hz, the pleth at 100 Hz (the waveform engine's rates). */
export const ECG_RATE_HZ = ECG_SAMPLE_RATE_HZ;
export const PLETH_RATE_HZ = PLETH_SAMPLE_RATE_HZ;

/**
 * The capnogram is drawn from this many samples per px of sweep: even samples are the CO2 value,
 * odd samples the zero line, so that the line between two samples is a vertical stroke and the
 * area under the trace is filled in the CO2 colour at every sweep speed (C3-CO2-005).
 */
export const CAPNOGRAM_SAMPLES_PER_PX = 4;

/**
 * The rate from which the capnogram is drawn at a sweep speed: {@link CAPNOGRAM_SAMPLES_PER_PX}
 * samples per px, so that the strokes of value and zero line cover every px column of the fill.
 *
 * @param speedMmPerS - The sweep speed of the curve field.
 * @returns The sample rate in Hz, a whole number.
 */
export function capnogramDrawRateHz(speedMmPerS: number): number {
  return Math.ceil(speedMmPerS * PX_PER_MM * CAPNOGRAM_SAMPLES_PER_PX);
}

/** Compression rate drawn when CPR is in progress, in compressions per minute (L15-ECG-010 analogy, C3-ECG-021). */
export const CPR_RATE_CPM = 110;

/** Strength of the electrode motion artefact when the patient flag is set (C3-ECG-021, OQ-265 analogy). */
export const MOTION_INTENSITY = 0.5;

/** Amplitude of the mains noise in mV when the patient flag `ecgNoise` is set, at 50 Hz (C3-ECG-021; the mains filter setting is not simulated). */
export const MAINS_AMPLITUDE_MV = 0.05;
export const MAINS_HZ = 50;

/**
 * The 20 Hz filter averages this many ECG samples: the moving average of N samples at 250 Hz
 * has its 3 dB point at 0.443 x 250 / N Hz, which is 20 Hz for 5.5 samples; 6 samples give about
 * 18.5 Hz, the nearest whole number (C3-ECG-016, OQ-585).
 * It acts on top of the monitoring band of the waveform engine (C3-SET-049).
 */
export const FILTER_20HZ_SAMPLES = Math.round(
  (MOVING_AVERAGE_3DB * ECG_RATE_HZ) / FILTER_20HZ_CUTOFF_HZ,
);

function flat(count: number): readonly number[] {
  return Array.from({ length: count }, () => 0);
}

function cprOf(patient: PatientSnapshot): CprOverlay | undefined {
  return patient.flags.cprInProgress
    ? { rateCpm: CPR_RATE_CPM, quality: patient.flags.cprQuality }
    : undefined;
}

/** The artefacts the patient flags ask for, the pacing of the pacer and the shocks the device delivered: compressions, motion, electrical noise, paced complexes and the shock artefact (C3-ECG-021, C3-PAC-038, C3-ECG-036). */
function overlaysOf(
  patient: PatientSnapshot,
  pacing: PacingOverlay | undefined,
  shockTimesMs: readonly number[],
): EcgOverlays {
  const cpr = cprOf(patient);
  return {
    ...(cpr === undefined ? {} : { cpr }),
    ...(pacing === undefined ? {} : { pacing }),
    ...(shockTimesMs.length === 0 ? {} : { shocks: { shockTimesMs: [...shockTimesMs] } }),
    ...(patient.flags.motion ? { motion: { intensity: MOTION_INTENSITY } } : {}),
    ...(patient.flags.ecgNoise
      ? { mains: { frequencyHz: MAINS_HZ, amplitudeMv: MAINS_AMPLITUDE_MV } }
      : {}),
  };
}

/** The moving average of `lag + 1` samples for `count` outputs, with a running sum (TS-70). */
function smoothed(values: Float32Array, lag: number, count: number): readonly number[] {
  if (lag === 0) {
    return Array.from(values.subarray(0, count));
  }
  const width = lag + 1;
  const output: number[] = [];
  let sum = 0;
  for (let index = 0; index < width; index += 1) {
    sum += values.at(index) ?? 0;
  }
  for (let index = 0; index < count; index += 1) {
    output.push(sum / width);
    sum += (values.at(index + width) ?? 0) - (values.at(index) ?? 0);
  }
  return output;
}

/**
 * The sampler of an ECG curve: millivolts of the lead, upside down for `-aVR`, smoothed by a short
 * average while the 20 Hz filter is on. The paced complexes of the pacer are drawn from its overlay,
 * on every lead including `DE`; the spikes are the device's own (C3-PAC-038, C3-PAC-045). A rhythm
 * the engine refuses draws the zero line. Every shock the device delivered adds the shock artefact on
 * every lead including `DE` (C3-ECG-036).
 *
 * @param patient - Where the patient is read from.
 * @param view - The curve.
 * @param pacing - Where the pacing overlay is read from.
 * @param shocks - Where the times of the delivered shocks are read from.
 * @returns The sampler.
 */
export function createEcgSampler(
  patient: PatientSource,
  view: CurveView,
  pacing: PacingSource = NO_PACING,
  shocks: ShockSource = NO_SHOCKS,
): SweepSampler {
  const sign = view.lead?.inverted === true ? -1 : 1;
  const lead = view.lead?.lead ?? "II";
  const lag = view.filter20Hz ? FILTER_20HZ_SAMPLES - 1 : 0;
  const stepMs = 1000 / ECG_RATE_HZ;
  return (t0Ms, count) => {
    const snapshot = patient();
    if (snapshot === undefined || view.trace !== "trace") {
      return flat(count);
    }
    try {
      const values = sampleEcg(
        curveEcgInputOf(
          snapshot,
          lead,
          { t0Ms: t0Ms - lag * stepMs, count: count + lag, sampleRateHz: ECG_RATE_HZ },
          overlaysOf(snapshot, pacing(), shocks()),
        ),
      );
      return smoothed(values, lag, count).map((value) => sign * value);
    } catch (error) {
      if (!(error instanceof WaveformError)) {
        throw error;
      }
      // A rhythm the engine refuses has no trace; the line stays on its baseline.
      return flat(count);
    }
  };
}

/**
 * The sampler of the pleth: the pulses divided by the perfusion index, so that the peaks stand at 1
 * and the curve is normalised (C3-SPO-005, "normalised curve", C3-SPO-009). Without a pulse, or
 * while the oximeter has no reading, the line is flat. Captured paced complexes give pulses when the
 * patient captures mechanically and has a pulse (C3-PAC-038, C3-PAC-102).
 *
 * @param patient - Where the patient is read from.
 * @param view - The curve.
 * @param pacing - Where the pacing overlay is read from.
 * @returns The sampler.
 */
export function createPlethSampler(
  patient: PatientSource,
  view: CurveView,
  pacing: PacingSource = NO_PACING,
): SweepSampler {
  return (t0Ms, count) => {
    const snapshot = patient();
    const index = snapshot?.vitals.perfusionIndex ?? 0;
    if (snapshot === undefined || view.trace !== "trace" || index <= 0) {
      return flat(count);
    }
    const cpr = cprOf(snapshot);
    const overlay = pacing();
    try {
      return Array.from(
        samplePleth({
          rhythm: snapshot.rhythm,
          perfusionIndex: index,
          t0Ms,
          count,
          sampleRateHz: PLETH_RATE_HZ,
          ...(cpr === undefined ? {} : { cpr }),
          ...(overlay === undefined
            ? {}
            : {
                pacing: {
                  ...overlay,
                  mechanicalCapture: snapshot.pacingResponse.mechanicalCapture,
                  pulsePresent: snapshot.flags.pulsePresent,
                },
              }),
        }),
        (value) => Math.max(value, 0) / index,
      );
    } catch (error) {
      if (!(error instanceof WaveformError)) {
        throw error;
      }
      // A rhythm the engine refuses has no pulses; the line stays on its baseline.
      return flat(count);
    }
  };
}

/**
 * The sampler of the capnogram in mmHg, drawn from {@link capnogramDrawRateHz}: the value at the
 * even samples and the zero line at the odd ones, which fills the area under the trace (C3-CO2-005,
 * C3-CO2-014). While the sensor starts the line is flat on the zero line (C3-CO2-002).
 *
 * @param patient - Where the patient is read from.
 * @param view - The curve.
 * @returns The sampler.
 */
export function createCapnogramSampler(patient: PatientSource, view: CurveView): SweepSampler {
  return (t0Ms, count) => {
    const snapshot = patient();
    if (snapshot === undefined || view.trace !== "trace") {
      return flat(count);
    }
    const rateHz = capnogramDrawRateHz(view.speedMmPerS);
    const first = Math.round((t0Ms * rateHz) / 1000);
    const cpr = cprOf(snapshot);
    const values = sampleCapnogram({
      seed: snapshot.respiration.seed,
      startedAtMs: snapshot.respiration.startedAtMs,
      rr: snapshot.vitals.rr,
      etco2: snapshot.vitals.etco2,
      t0Ms,
      count,
      sampleRateHz: rateHz,
      ...(cpr === undefined ? {} : { cpr }),
    });
    return Array.from(values, (value, index) => ((first + index) % 2 === 0 ? value : 0));
  };
}
