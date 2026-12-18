import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import {
  BEAT_FIXTURES,
  CONTINUOUS_FIXTURES,
  FIXTURE_SEED,
  rhythmOf,
} from "../schedule/fixtures.test-support.js";
import { continuousSignalsOf } from "./continuous-signals.js";
import { ECG_LEADS, isLimbLead } from "./ecg-lead.js";
import { projectOnLead } from "./heart-vector.js";
import { leadRecord } from "./measure/beat-fixtures.test-support.js";
import { PACE_PULSE_WIDTH_MS } from "./pacing.js";
import { createRhythmModel } from "./rhythm-model.js";
import { sampleEcgLeads } from "./sample-ecg-leads.js";
import { sampleEcg } from "./sample-ecg.js";

import type { RhythmFixture } from "../schedule/fixtures.test-support.js";
import type { ScaledSignal } from "./continuous-signals.js";
import type { ChestShares, DipoleSignal } from "./dipole-signal.js";
import type { EcgSampleInput } from "./ecg-input.js";
import type { EcgLead } from "./ecg-lead.js";
import type { EcgOverlays } from "./ecg-overlays.js";

/**
 * Test helpers of the ECG tests (not exported from the package).
 */

/** Samples per second of the default grid. */
export const RATE_HZ = 250;

/** Every catalogue-like rhythm: beats first, then the continuous generators. */
export const ALL_FIXTURES: readonly RhythmFixture[] = [...BEAT_FIXTURES, ...CONTINUOUS_FIXTURES];

/**
 * The fixture of a name.
 *
 * @param name - Name of the fixture.
 * @returns The fixture.
 */
export function fixtureNamed(name: string): RhythmFixture {
  const found = ALL_FIXTURES.find((fixture) => fixture.name === name);
  if (found === undefined) {
    throw new Error(`No fixture named ${name}`);
  }
  return found;
}

/**
 * A rhythm of a fixture with another descriptor of the shock advisory, which
 * sets the amplitude of ventricular fibrillation.
 *
 * @param fixture - The rhythm.
 * @param peakToPeakMv - Peak-to-peak amplitude of the advisory descriptor.
 * @param seed - Seed of the rhythm.
 * @returns The rhythm.
 */
export function withPeakToPeak(
  fixture: RhythmFixture,
  peakToPeakMv: number,
  seed: number = FIXTURE_SEED,
): PatientRhythm {
  const rhythm = rhythmOf(fixture, seed);
  return PatientRhythmSchema.parse({
    ...rhythm,
    shockAdvisory: { ...rhythm.shockAdvisory, peakToPeakMv },
  });
}

/**
 * Samples a window of a rhythm in a lead.
 *
 * @param rhythm - The rhythm.
 * @param t0Ms - Start of the window.
 * @param durationMs - Length of the window.
 * @param lead - The lead; II when omitted.
 * @param extra - More input fields (overlays, the previous rhythm, the sample rate).
 * @returns The samples.
 */
export function sampleWindow(
  rhythm: PatientRhythm,
  t0Ms: number,
  durationMs: number,
  lead: EcgLead = "II",
  extra: Partial<EcgSampleInput> = {},
): Float32Array {
  return sampleEcg({
    rhythm,
    lead,
    t0Ms,
    count: Math.round((durationMs * (extra.sampleRateHz ?? RATE_HZ)) / 1000),
    ...extra,
  });
}

/**
 * Peak-to-peak amplitude of samples.
 *
 * @param samples - The samples.
 * @returns Highest minus lowest value.
 */
export function peakToPeak(samples: ArrayLike<number>): number {
  const values = Array.from(samples);
  return Math.max(...values) - Math.min(...values);
}

/**
 * Largest absolute difference of two equally long sample lists.
 *
 * @param first - Samples.
 * @param second - Samples.
 * @returns The largest difference.
 */
export function maxDifference(first: ArrayLike<number>, second: ArrayLike<number>): number {
  const left = Array.from(first);
  const right = Array.from(second);
  return left.reduce(
    (largest, value, index) => Math.max(largest, Math.abs(value - (right.at(index) ?? Infinity))),
    0,
  );
}

/**
 * Whether a per-lead voltage of the amplifier covers a sample of a 250 Hz window that starts at 0: a
 * pace marker (2 mV in every lead) or the shock artefact from the shock on. They are not heart
 * vectors, so the identities of the limb leads (I + III = II, aVR + aVL + aVF = 0) do not hold in
 * them (TL-09).
 *
 * @param overlays - The overlays of the query.
 * @param index - Index of the sample.
 * @returns `true` when a pace marker or the shock artefact is part of the sample.
 */
export function isAmplifierSample(overlays: EcgOverlays, index: number): boolean {
  const timeMs = (index * 1000) / RATE_HZ;
  const inSpike =
    overlays.pacing?.spikes !== false &&
    (overlays.pacing?.pulseTimesMs ?? []).some(
      (pulseMs) => timeMs >= pulseMs && timeMs < pulseMs + PACE_PULSE_WIDTH_MS,
    );
  const shocked = (overlays.shocks?.shockTimesMs ?? []).some((shockMs) => timeMs >= shockMs);
  return inSpike || shocked;
}

/**
 * The wave components of a continuous rhythm: the components of ventricular fibrillation, of the
 * flutter waves or of the fibrillatory waves, without the baseline wander (the last signal of
 * `continuousSignalsOf`) and without the beats.
 *
 * @param rhythm - The rhythm.
 * @returns The components with their factors.
 */
export function waveComponentsOf(rhythm: PatientRhythm): readonly ScaledSignal[] {
  return continuousSignalsOf(createRhythmModel(rhythm)).slice(0, -1);
}

/**
 * The curves of wave components over a window from time 0, each worked out once.
 *
 * @param components - The components, see {@link waveComponentsOf}.
 * @param durationMs - Length of the window.
 * @param sampleRateHz - Samples per second; 250 when omitted.
 * @returns One array of unit-vector values (`valueAt`) per component.
 */
function componentCurves(
  components: readonly ScaledSignal[],
  durationMs: number,
  sampleRateHz: number,
): readonly (readonly number[])[] {
  return components.map(({ signal }) =>
    Array.from({ length: (durationMs * sampleRateHz) / 1000 }, (_, index) =>
      signal.valueAt((index * 1000) / sampleRateHz),
    ),
  );
}

/** The near-field share of a signal in a lead (ADR 0019): none in a limb lead. */
function nearFieldShare(signal: DipoleSignal, lead: EcgLead): number {
  if (isLimbLead(lead)) {
    return 0;
  }
  const shares: ChestShares = signal.nearField ?? {};
  // A destructured computed key is a typed lookup of the chest leads, not an index into unknown data.
  const { [lead]: share } = shares;
  return share ?? 0;
}

function sumInLead(
  components: readonly ScaledSignal[],
  curves: readonly (readonly number[])[],
  lead: EcgLead,
): readonly number[] {
  const factors = components.map(
    ({ signal, gain }) =>
      gain * (projectOnLead(signal.vector, lead) + nearFieldShare(signal, lead)),
  );
  const [first] = curves;
  return Array.from({ length: first?.length ?? 0 }, (_, index) =>
    curves.reduce((sum, curve, part) => sum + (factors.at(part) ?? 0) * (curve.at(index) ?? 0), 0),
  );
}

/**
 * The sum of wave components in a lead: every component along its vector, projected on the lead,
 * plus its near-field share in a chest lead (ADR 0019), times its factor.
 *
 * @param components - The components, see {@link waveComponentsOf}.
 * @param lead - The lead.
 * @param durationMs - Length of the window from time 0.
 * @param sampleRateHz - Samples per second; 250 when omitted.
 * @returns The voltages in millivolts.
 */
export function waveSamples(
  components: readonly ScaledSignal[],
  lead: EcgLead,
  durationMs: number,
  sampleRateHz: number = RATE_HZ,
): readonly number[] {
  return sumInLead(components, componentCurves(components, durationMs, sampleRateHz), lead);
}

/**
 * The sum of wave components in all twelve leads; every component is evaluated once.
 *
 * @param components - The components, see {@link waveComponentsOf}.
 * @param durationMs - Length of the window from time 0.
 * @param sampleRateHz - Samples per second; 250 when omitted.
 * @returns The voltages of every lead in millivolts.
 */
export function waveLeads(
  components: readonly ScaledSignal[],
  durationMs: number,
  sampleRateHz: number = RATE_HZ,
): Record<EcgLead, readonly number[]> {
  const curves = componentCurves(components, durationMs, sampleRateHz);
  return leadRecord((lead) => sumInLead(components, curves, lead));
}

/**
 * Samples a window of a rhythm in all twelve leads with one call of `sampleEcgLeads`.
 *
 * @param rhythm - The rhythm.
 * @param t0Ms - Start of the window.
 * @param durationMs - Length of the window.
 * @param sampleRateHz - Samples per second; 250 when omitted.
 * @returns The samples of every lead.
 */
export function sampleAllLeads(
  rhythm: PatientRhythm,
  t0Ms: number,
  durationMs: number,
  sampleRateHz: number = RATE_HZ,
): Record<EcgLead, Float32Array> {
  const result = sampleEcgLeads({
    rhythm,
    leads: [...ECG_LEADS],
    t0Ms,
    count: Math.round((durationMs * sampleRateHz) / 1000),
    sampleRateHz,
  });
  return leadRecord((lead) => result.samples.at(result.leads.indexOf(lead)) ?? new Float32Array(0));
}
