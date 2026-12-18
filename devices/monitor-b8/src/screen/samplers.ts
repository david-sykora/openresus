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

import { cprOverlayOf, ecgOverlaysOf } from "../monitoring/artefacts.js";
import { PI_THREE_STARS } from "../monitoring/spo2-channel.js";
import { capnogramRateHz } from "./sweep.js";

import type { CapnogramTrace, EcgTrace, FieldView, PlethTrace } from "./waveform-fields.js";

/** Where a sampler reads what it draws: the field as it is now and the patient as it is now. */
export interface SamplerSource {
  readonly field: () => FieldView;
  readonly patient: () => PatientSnapshot | undefined;
}

function flat(count: number): readonly number[] {
  return Array.from({ length: count }, () => 0);
}

/** An ECG lead in px: mV times px per mV, clipped by the sweep at the edges of the row (B8-ECG-012). */
function ecgPx(
  patient: PatientSnapshot,
  trace: EcgTrace,
  t0Ms: number,
  count: number,
): readonly number[] {
  const values = sampleEcg({
    rhythm: patient.rhythm,
    pathology: patient.ecgPathology,
    lead: trace.lead,
    t0Ms,
    count,
    sampleRateHz: ECG_SAMPLE_RATE_HZ,
    overlays: ecgOverlaysOf(patient),
  });
  return Array.from(values, (value) => value * trace.pxPerMv);
}

/**
 * The pleth in px: the pulses divided by the perfusion index, so that a peak stands at 1, times the
 * pulse height of the size, in proportion to the perfusion index below 1 % (B8-SPO-006).
 */
function plethPx(
  patient: PatientSnapshot,
  trace: PlethTrace,
  t0Ms: number,
  count: number,
): readonly number[] {
  const index = patient.vitals.perfusionIndex ?? 0;
  if (index <= 0) {
    return flat(count);
  }
  const cpr = cprOverlayOf(patient);
  const height = trace.pulsePx * Math.min(index / PI_THREE_STARS, 1);
  const values = samplePleth({
    rhythm: patient.rhythm,
    perfusionIndex: index,
    t0Ms,
    count,
    sampleRateHz: PLETH_SAMPLE_RATE_HZ,
    ...(cpr === undefined ? {} : { cpr }),
  });
  return Array.from(values, (value) => (Math.max(value, 0) / index) * height);
}

/** The capnogram in px: mmHg times px per mmHg of the scale (B8-CO2-005, B8-CO2-006). */
function capnogramPx(
  patient: PatientSnapshot,
  trace: CapnogramTrace,
  speedMmPerS: number,
  t0Ms: number,
  count: number,
): readonly number[] {
  const cpr = cprOverlayOf(patient);
  const values = sampleCapnogram({
    seed: patient.respiration.seed,
    startedAtMs: patient.respiration.startedAtMs,
    rr: patient.vitals.rr,
    etco2: patient.vitals.etco2,
    t0Ms,
    count,
    sampleRateHz: capnogramRateHz(speedMmPerS),
    ...(cpr === undefined ? {} : { cpr }),
  });
  return Array.from(values, (value) => value * trace.pxPerMmHg);
}

/**
 * The sampler of a field: it reads the field and the patient at the moment a frame asks, so a lead
 * chosen in the menu, a lead that is lost or a probe that comes off applies in the same frame and
 * the trace goes on from the sweep position (B8-ECG-006, B8-ECG-043). A flat line, a patient that
 * is not there and a rhythm the waveform engine refuses all give the baseline.
 *
 * @param source - The field and the patient, read when a frame asks.
 * @returns The sampler.
 */
export function createSampler(source: SamplerSource): SweepSampler {
  return (t0Ms, count) => {
    const field = source.field();
    const patient = source.patient();
    const { trace } = field;
    if (patient === undefined || trace.kind === "flat") {
      return flat(count);
    }
    try {
      switch (trace.kind) {
        case "ecg":
          return ecgPx(patient, trace, t0Ms, count);
        case "pleth":
          return plethPx(patient, trace, t0Ms, count);
        case "capnogram":
          return capnogramPx(patient, trace, field.speedMmPerS, t0Ms, count);
      }
    } catch (error) {
      if (!(error instanceof WaveformError)) {
        throw error;
      }
      // A rhythm or vital the waveform engine refuses has no trace; the line stays on its baseline.
      return flat(count);
    }
  };
}
