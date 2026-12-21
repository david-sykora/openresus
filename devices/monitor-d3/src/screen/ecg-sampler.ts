import type { SweepSampler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ, WaveformError, sampleEcg } from "@openresus/waveforms";
import type { EcgLead, PacingOverlay } from "@openresus/waveforms";

import { ecgOverlaysOf } from "../monitoring/artefacts.js";
import { leadAt } from "../monitoring/ecg-trace.js";

import type { Trace } from "../monitoring/ecg-trace.js";

/** Where the sampler of an ECG row reads what it draws: the patient and the history of the row, as they are when a frame asks. */
export interface EcgSamplerSource {
  readonly patient: () => PatientSnapshot | undefined;
  readonly trace: () => Trace;
  /** The pacing overlay of the device's own pacer (D3-PAC-037): the paced complexes of the captured pulses; `undefined` without pulses. */
  readonly pacing?: () => PacingOverlay | undefined;
  /** The clock times of the shocks the device delivered, oldest first (D3-ECG-249); none without the reader. */
  readonly shocks?: () => readonly number[];
}

/** What the ECG rows read from the machine: the patient and the history of each row. */
export interface EcgTraceSource {
  readonly patient: () => PatientSnapshot | undefined;
  readonly trace: (row: "ecg1" | "ecg2") => Trace;
  /** The pacing overlay of the device's own pacer; the rows draw the paced complexes from it (D3-PAC-037). */
  readonly pacing?: () => PacingOverlay | undefined;
  /** The clock times of the shocks the device delivered; the rows draw the shock artefact from them (D3-ECG-249). */
  readonly shocks?: () => readonly number[];
}

/** The sample lines of a run of consecutive samples of one lead, in mV. */
function leadRun(
  patient: PatientSnapshot,
  lead: EcgLead,
  t0Ms: number,
  count: number,
  pacing: PacingOverlay | undefined,
  shockTimesMs: readonly number[],
): readonly number[] {
  try {
    return Array.from(
      sampleEcg({
        rhythm: patient.rhythm,
        pathology: patient.ecgPathology,
        lead,
        t0Ms,
        count,
        sampleRateHz: ECG_SAMPLE_RATE_HZ,
        overlays: {
          ...ecgOverlaysOf(patient),
          ...(pacing === undefined ? {} : { pacing }),
          ...(shockTimesMs.length === 0 ? {} : { shocks: { shockTimesMs: [...shockTimesMs] } }),
        },
      }),
    );
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // A rhythm the engine refuses has no trace; the line stays on its baseline.
    return Array.from({ length: count }, () => 0);
  }
}

/**
 * The sampler of an ECG row: it reads the patient and the history of the row at the moment a frame
 * asks, so a lead chosen in a menu, a lead that is lost or a pad that comes off applies from the
 * time of its change and the trace goes on from the sweep position (D3-ECG-027). A time at which
 * the row has no valid signal gives the baseline; the dashed line of those times is drawn instead
 * of it (`ecg-dashes.ts`). Values are in mV; the gain of the row is the mapping of the sweep. The
 * shocks the device delivered add the shock artefact on every row, the `Pads` source included
 * (D3-ECG-249).
 *
 * @param source - The patient and the history of the row.
 * @returns The sampler.
 */
export function createEcgSampler(source: EcgSamplerSource): SweepSampler {
  return (t0Ms, count) => {
    const patient = source.patient();
    const trace = source.trace();
    const pacing = source.pacing?.();
    const shockTimesMs = source.shocks?.() ?? [];
    const values: number[] = [];
    let start = 0;
    while (start < count) {
      const timeOf = (index: number): number => t0Ms + (index * 1000) / ECG_SAMPLE_RATE_HZ;
      const lead = leadAt(trace, timeOf(start));
      let end = start + 1;
      while (end < count && leadAt(trace, timeOf(end)) === lead) {
        end += 1;
      }
      values.push(
        ...(patient === undefined || lead === undefined
          ? Array.from({ length: end - start }, () => 0)
          : leadRun(patient, lead, timeOf(start), end - start, pacing, shockTimesMs)),
      );
      start = end;
    }
    return values;
  };
}
