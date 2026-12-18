import type { SweepSampler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";
import { sampleCapnogram, samplePleth, sampleEcg, WaveformError } from "@openresus/waveforms";
import type { EcgLead, EcgOverlays, PacingOverlay } from "@openresus/waveforms";

import { segmentAt, sizeFactor, waveformLead } from "../../monitoring/index.js";
import { CAPNO_RATE_HZ, ECG_RATE_HZ, PLETH_RATE_HZ } from "./channel-geometry.js";
import { ecgSampleInputOf } from "./ecg-sample-input.js";

import type { Ch1Source, TraceSegment } from "../../monitoring/index.js";

/**
 * The samplers of the sweep channels (L15-SCR-063): pure functions of the
 * patient snapshot and of the session time, read when a frame asks for them.
 * The waveform engine gives the same values for the same times, so a sampler
 * is a pure lookup on the sample grid (the rule of `SweepSampler`).
 */

/** Compression rate drawn when CPR is in progress, in compressions per minute (the engine's typical default). */
export const CPR_RATE_CPM = 110;

/** Strength of the electrode motion artefact when the patient flag is set (OQ-265). */
export const MOTION_INTENSITY = 0.5;

/** Amplitude of the mains noise in mV when the patient flag `ecgNoise` is set (OQ-265). */
export const MAINS_AMPLITUDE_MV = 0.05;

/** The ECG lead and size in force at a time. */
export interface LeadAtTime {
  readonly lead: EcgLead;
  /** Multiplies the millivolts: the size in cm/mV (1 is x1.0). */
  readonly factor: number;
}

/** Where a sampler reads what it draws from. */
export interface SamplerSources {
  /** The patient now; read for every request. */
  readonly patient: () => PatientSnapshot | undefined;
  /** The mains frequency of the setup profile in Hz. */
  readonly mainsHz: () => 50 | 60;
  /** Session times of the shocks delivered, for the shock artefact of the ECG (L15-MAN-026). */
  readonly shockTimesMs: () => readonly number[];
  /** The pacing overlay of the pacer: its delivered pulses with the capture each had; `undefined` before the first pulse. */
  readonly pacing: () => PacingOverlay | undefined;
}

function flat(count: number): readonly number[] {
  return Array.from({ length: count }, () => 0);
}

/**
 * A sampler that gives one value at all times: the line the CO2 channel draws
 * while the module initialises (L15-CO2-001).
 *
 * @param value - The value in waveform units.
 * @returns The sampler.
 */
export function createConstantSampler(value: number): SweepSampler {
  return (_t0Ms, count) => Array.from({ length: count }, () => value);
}

/** The compression overlay of the waveform engine. */
interface CprOverlay {
  readonly rateCpm: number;
  readonly quality: number;
}

function cprOf(patient: PatientSnapshot): CprOverlay | undefined {
  return patient.flags.cprInProgress
    ? { rateCpm: CPR_RATE_CPM, quality: patient.flags.cprQuality }
    : undefined;
}

/**
 * The lead and size that channel 1 draws at a time.
 *
 * @param timeline - What channel 1 drew from when, oldest first.
 * @returns A function from a time to the lead and size.
 */
export function leadFromTimeline(
  timeline: () => readonly TraceSegment[],
): (atMs: number) => LeadAtTime {
  return (atMs) => {
    const segment = segmentAt(timeline(), atMs);
    return segment === undefined
      ? { lead: "II", factor: 1 }
      : { lead: waveformLead(segment.source), factor: sizeFactor(segment.sizeIndex) };
  };
}

/**
 * A fixed lead at size x1.0, for channels 2 and 3 (OQ-262).
 *
 * @param source - The lead; `Paddles` is drawn as lead II (OQ-255).
 * @returns A function from a time to the lead and size.
 */
export function fixedLead(source: Ch1Source): (atMs: number) => LeadAtTime {
  const lead = waveformLead(source);
  return () => ({ lead, factor: 1 });
}

/** The artefacts the patient flags ask for (L15-ECG-010) and the shocks the device delivered (L15-MAN-026). */
function overlaysOf(
  patient: PatientSnapshot,
  mainsHz: 50 | 60,
  shockTimesMs: readonly number[],
  pacing: PacingOverlay | undefined,
): EcgOverlays {
  const cpr = cprOf(patient);
  return {
    ...(cpr === undefined ? {} : { cpr }),
    // The pulse itself is not drawn (L15-PAC-004); the pace marker stands for it.
    ...(pacing === undefined ? {} : { pacing: { ...pacing, spikes: false } }),
    ...(shockTimesMs.length === 0 ? {} : { shocks: { shockTimesMs: [...shockTimesMs] } }),
    ...(patient.flags.motion ? { motion: { intensity: MOTION_INTENSITY } } : {}),
    ...(patient.flags.ecgNoise
      ? { mains: { frequencyHz: mainsHz, amplitudeMv: MAINS_AMPLITUDE_MV } }
      : {}),
  };
}

/** Whether two moments are drawn from the same lead at the same size. */
function sameLead(left: LeadAtTime, right: LeadAtTime): boolean {
  return left.lead === right.lead && left.factor === right.factor;
}

/** The mV of one run of samples of one lead, times the size; zeros when the engine refuses the request. */
function runOf(
  patient: PatientSnapshot,
  overlays: EcgOverlays,
  lead: LeadAtTime,
  startMs: number,
  count: number,
): readonly number[] {
  try {
    const values = sampleEcg(ecgSampleInputOf(patient, overlays, lead.lead, startMs, count));
    return Array.from(values, (value) => value * lead.factor);
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    return flat(count);
  }
}

/**
 * The ECG sampler of a channel.
 *
 * @param sources - The patient and the mains frequency.
 * @param leadAt - The lead and size by time.
 * @param delayMs - The channel shows what the lead drew this long ago (the cascade of channel 2, L15-ECG-009).
 * @returns The sampler in mV times the size.
 */
export function createEcgSampler(
  sources: SamplerSources,
  leadAt: (atMs: number) => LeadAtTime,
  delayMs: number,
): SweepSampler {
  const stepMs = 1000 / ECG_RATE_HZ;
  return (t0Ms, count) => {
    const patient = sources.patient();
    if (patient === undefined) {
      return flat(count);
    }
    const overlays = overlaysOf(
      patient,
      sources.mainsHz(),
      sources.shockTimesMs(),
      sources.pacing(),
    );
    const timeOf = (index: number): number => t0Ms + index * stepMs - delayMs;
    const result: number[] = [];
    let index = 0;
    while (index < count) {
      const first = leadAt(timeOf(index));
      let end = index + 1;
      while (end < count && sameLead(first, leadAt(timeOf(end)))) {
        end += 1;
      }
      result.push(...runOf(patient, overlays, first, timeOf(index), end - index));
      index = end;
    }
    return result;
  };
}

/**
 * The pleth sampler (L15-SPO-007): the perfusion index in percent, 0 at the foot of the pulse.
 *
 * @param sources - The patient.
 * @returns The sampler.
 */
export function createPlethSampler(sources: SamplerSources): SweepSampler {
  return (t0Ms, count) => {
    const patient = sources.patient();
    if (patient === undefined) {
      return flat(count);
    }
    const cpr = cprOf(patient);
    const pacing = sources.pacing();
    try {
      return Array.from(
        samplePleth({
          rhythm: patient.rhythm,
          perfusionIndex: patient.vitals.perfusionIndex,
          t0Ms,
          count,
          sampleRateHz: PLETH_RATE_HZ,
          ...(cpr === undefined ? {} : { cpr }),
          // The pleth follows the same pulses and the snapshot's `pulsePresent`.
          ...(pacing === undefined
            ? {}
            : {
                pacing: {
                  ...pacing,
                  mechanicalCapture: patient.pacingResponse.mechanicalCapture,
                  pulsePresent: patient.flags.pulsePresent,
                },
              }),
        }),
      );
    } catch (error) {
      if (!(error instanceof WaveformError)) {
        throw error;
      }
      return flat(count);
    }
  };
}

/**
 * The capnogram sampler (L15-CO2-003): CO2 in mmHg.
 *
 * @param sources - The patient.
 * @returns The sampler.
 */
export function createCapnogramSampler(sources: SamplerSources): SweepSampler {
  return (t0Ms, count) => {
    const patient = sources.patient();
    if (patient === undefined) {
      return flat(count);
    }
    const cpr = cprOf(patient);
    return Array.from(
      sampleCapnogram({
        seed: patient.respiration.seed,
        startedAtMs: patient.respiration.startedAtMs,
        rr: patient.vitals.rr,
        etco2: patient.vitals.etco2,
        t0Ms,
        count,
        sampleRateHz: CAPNO_RATE_HZ,
        ...(cpr === undefined ? {} : { cpr }),
      }),
    );
  };
}
