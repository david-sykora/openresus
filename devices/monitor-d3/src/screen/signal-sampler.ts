import type { SweepSampler } from "@openresus/device-sdk/sweep";
import type { PatientSnapshot } from "@openresus/protocol";
import {
  PLETH_SAMPLE_RATE_HZ,
  WaveformError,
  sampleCapnogram,
  samplePleth,
} from "@openresus/waveforms";

import { cprOverlayOf } from "../monitoring/artefacts.js";
import { gateOnAt } from "../monitoring/gate.js";
import { heightOf } from "./layout.js";
import { restLineOffsetOf, sampleRateOf } from "./sweep.js";
import { CO2_SCALE_TOP_FROM_TOP } from "./wave-layout.js";

import type { Gate } from "../monitoring/gate.js";
import type { RowView } from "./wave-rows.js";

/**
 * The samplers of the pleth row and the capnogram row (D3-SPO-004 to D3-SPO-006, D3-SPO-009,
 * D3-CO2-005 to D3-CO2-008): a time at which the row had no signal gives the flat line, any other
 * time the waveform of the engine in px. They read the patient and the history of the row when a
 * frame asks, as the ECG sampler does (`ecg-sampler.ts`), so a change applies from the sweep
 * position.
 */

/** The peak-to-peak height of the pleth is this share of the row height at a perfusion index of {@link PLETH_FULL_PERCENT} or more (D3-SPO-009, OQ-2166). */
export const PLETH_PEAK_SHARE = 0.6;

/** The perfusion index in percent from which the pleth has its full height (D3-SPO-009). */
export const PLETH_FULL_PERCENT = 2;

/** Where the samplers of the rows read what they draw: the patient and the history of each row. */
export interface SignalSource {
  readonly patient: () => PatientSnapshot | undefined;
  readonly gate: (row: "pleth" | "co2") => Gate;
}

/** The scale of the capnogram row in px. */
export interface CapnogramScale {
  /** The value of the scale top in mmHg: a value above it is clipped at the dotted line (D3-CO2-008). */
  readonly topMmHg: number;
  /** The px per mmHg between the zero line and the scale top line (D3-SCR-034). */
  readonly pxPerMmHg: number;
  /** The sample rate of the sweep in Hz. */
  readonly sampleRateHz: number;
}

function flat(count: number): readonly number[] {
  return Array.from({ length: count }, () => 0);
}

/**
 * The pleth in px relative to the baseline of the row: the pulses divided by the perfusion index, so
 * that a peak stands at 1, times the pulse height (60 % of the row height from a perfusion index of
 * 2 %, in proportion below), centred on the baseline (D3-SPO-009, OQ-2433).
 */
function plethRun(
  patient: PatientSnapshot,
  rowHeight: number,
  t0Ms: number,
  count: number,
): readonly number[] {
  const index = patient.vitals.perfusionIndex ?? 0;
  if (index <= 0) {
    return flat(count);
  }
  const cpr = cprOverlayOf(patient);
  const pulsePx = PLETH_PEAK_SHARE * rowHeight * Math.min(index / PLETH_FULL_PERCENT, 1);
  const values = samplePleth({
    rhythm: patient.rhythm,
    perfusionIndex: index,
    t0Ms,
    count,
    sampleRateHz: PLETH_SAMPLE_RATE_HZ,
    ...(cpr === undefined ? {} : { cpr }),
  });
  return Array.from(values, (value) => (Math.max(value, 0) / index) * pulsePx - pulsePx / 2);
}

/** The capnogram in px: mmHg clipped at the scale top times the px per mmHg (D3-CO2-008). */
function capnogramRun(
  patient: PatientSnapshot,
  scale: CapnogramScale,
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
    sampleRateHz: scale.sampleRateHz,
    ...(cpr === undefined ? {} : { cpr }),
  });
  return Array.from(
    values,
    (value) => Math.min(Math.max(value, 0), scale.topMmHg) * scale.pxPerMmHg,
  );
}

/** Runs `signal` over the stretches of the window in which the row has its signal and the flat line over the others. */
function gatedRuns(
  gate: Gate,
  sampleRateHz: number,
  t0Ms: number,
  count: number,
  signal: (runT0Ms: number, runCount: number) => readonly number[],
): readonly number[] {
  const timeOf = (index: number): number => t0Ms + (index * 1000) / sampleRateHz;
  const values: number[] = [];
  let start = 0;
  while (start < count) {
    const on = gateOnAt(gate, timeOf(start));
    let end = start + 1;
    while (end < count && gateOnAt(gate, timeOf(end)) === on) {
      end += 1;
    }
    values.push(...(on ? signal(timeOf(start), end - start) : flat(end - start)));
    start = end;
  }
  return values;
}

/** The values of a refused rhythm or vital: the line stays on its baseline. */
function guarded(
  run: (patient: PatientSnapshot, t0Ms: number, count: number) => readonly number[],
  patient: PatientSnapshot | undefined,
  t0Ms: number,
  count: number,
): readonly number[] {
  if (patient === undefined) {
    return flat(count);
  }
  try {
    return run(patient, t0Ms, count);
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // A rhythm or vital the waveform engine refuses has no trace; the line stays on its baseline.
    return flat(count);
  }
}

/**
 * The sampler of a pleth row: the pleth where the probe has been on for 2 s and the patient has a
 * pulse, the baseline elsewhere (D3-SPO-004 to D3-SPO-006). Values are px from the baseline.
 *
 * @param source - The patient and the history of the row.
 * @param rowHeight - The height of the row in px.
 * @returns The sampler; the sweep reads the pleth at {@link PLETH_SAMPLE_RATE_HZ}.
 */
export function createPlethSampler(source: SignalSource, rowHeight: number): SweepSampler {
  return (t0Ms, count) =>
    gatedRuns(source.gate("pleth"), PLETH_SAMPLE_RATE_HZ, t0Ms, count, (runT0Ms, runCount) =>
      guarded(
        (patient, from, length) => plethRun(patient, rowHeight, from, length),
        source.patient(),
        runT0Ms,
        runCount,
      ),
    );
}

/**
 * The sampler of a capnogram row: the capnogram while the module measures, the line is attached and
 * there is no apnea, or compressions bring CO2 during one; the zero line elsewhere (D3-CO2-002 to
 * D3-CO2-007, D3-CO2-013). Values are px from the zero line.
 *
 * @param source - The patient and the history of the row.
 * @param scale - The scale top and the px per mmHg.
 * @returns The sampler.
 */
export function createCapnogramSampler(source: SignalSource, scale: CapnogramScale): SweepSampler {
  return (t0Ms, count) =>
    gatedRuns(source.gate("co2"), scale.sampleRateHz, t0Ms, count, (runT0Ms, runCount) =>
      guarded(
        (patient, from, length) => capnogramRun(patient, scale, from, length),
        source.patient(),
        runT0Ms,
        runCount,
      ),
    );
}

/**
 * The sampler of a pleth or capnogram row from its view: px from the baseline of the row. A capnogram
 * is drawn against the scale top of the row (D3-CO2-008, D3-SCR-034). The other rows have none.
 *
 * @param row - The row as the screen draws it.
 * @param source - The patient and the history of the rows.
 * @returns The sampler, or `undefined` for a row that is neither a pleth nor a capnogram row.
 */
export function createRowSampler(row: RowView, source: SignalSource): SweepSampler | undefined {
  const height = heightOf(row.box);
  if (row.kind === "pleth") {
    return createPlethSampler(source, height);
  }
  if (row.kind === "co2" && row.co2 !== undefined) {
    return createCapnogramSampler(source, {
      topMmHg: row.co2.topMmHg,
      pxPerMmHg: (restLineOffsetOf("co2", height) - CO2_SCALE_TOP_FROM_TOP) / row.co2.topMmHg,
      sampleRateHz: sampleRateOf("co2", row.speedMmPerS),
    });
  }
  return undefined;
}
