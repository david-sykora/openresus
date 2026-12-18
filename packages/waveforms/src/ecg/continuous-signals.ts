import {
  FIBRILLATORY_COMPONENTS,
  FLUTTER_COMPONENTS,
  FLUTTER_PEAK_TO_PEAK_MV,
  createFibrillatoryWaves,
  createFlutterWaves,
} from "./atrial-waves.js";
import { BASELINE_WANDER_SIGMA_MV, createBaselineWander } from "./baseline-wander.js";
import {
  DEFAULT_FIBRILLATION_HZ,
  FIBRILLATION_COMPONENTS,
  createFibrillation,
} from "./fibrillation.js";
import { REFERENCE_AMPLITUDE_MV } from "./rhythm-model.js";

import type { DipoleSignal } from "./dipole-signal.js";
import type { RhythmModel } from "./rhythm-model.js";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/** Seconds in a minute. */
const SECONDS_PER_MINUTE = 60;

/** Standard deviation of the baseline wander of fibrillation, relative to its peak-to-peak amplitude. */
const FIBRILLATION_WANDER_SHARE = 0.01;

/** A dipole signal with the factor it is drawn with. */
export interface ScaledSignal {
  /** The signal. */
  readonly signal: DipoleSignal;
  /** Factor of the signal. */
  readonly gain: number;
}

function fibrillationFrequencyHz(model: RhythmModel): number {
  const rate = model.rhythm.rateBpm;
  return rate !== null && rate > 0 ? rate / SECONDS_PER_MINUTE : DEFAULT_FIBRILLATION_HZ;
}

function fibrillationSignals(model: RhythmModel): readonly ScaledSignal[] {
  const { peakToPeakMv } = model.rhythm.shockAdvisory;
  return FIBRILLATION_COMPONENTS.map((component) => ({
    signal: createFibrillation(model.rng.fork(component.forkLabel), {
      frequencyHz: fibrillationFrequencyHz(model) * component.frequencyFactor,
      peakToPeakMv,
      vector: component.vector,
    }),
    gain: 1,
  }));
}

function flutterSignals(model: RhythmModel, atrialRateBpm: number): readonly ScaledSignal[] {
  const gain = model.rhythm.amplitudeMv / REFERENCE_AMPLITUDE_MV;
  return FLUTTER_COMPONENTS.map((component) => ({
    signal: createFlutterWaves({
      startMs: model.rhythm.startedAtMs,
      periodMs: MS_PER_MINUTE / atrialRateBpm,
      peakToPeakMv: FLUTTER_PEAK_TO_PEAK_MV,
      component,
    }),
    gain,
  }));
}

function fibrillatorySignals(model: RhythmModel): readonly ScaledSignal[] {
  const gain = model.rhythm.amplitudeMv / REFERENCE_AMPLITUDE_MV;
  return FIBRILLATORY_COMPONENTS.map((component) => ({
    signal: createFibrillatoryWaves(model.rng.fork(component.forkLabel), component),
    gain,
  }));
}

/**
 * The signals of a rhythm that are not beats: the components of ventricular
 * fibrillation, of the flutter waves and of the fibrillatory waves of atrial
 * fibrillation (two or three each, every one a heart vector times its own time
 * course) and the baseline wander that every rhythm has (asystole is the
 * wander alone). The wander is always the last entry.
 *
 * @param model - The prepared rhythm.
 * @returns The signals with their factors.
 */
export function continuousSignalsOf(model: RhythmModel): readonly ScaledSignal[] {
  const { generator, rhythm } = model;
  const wander = (sigmaMv: number): ScaledSignal => ({
    signal: createBaselineWander(model.rng.fork("wander"), sigmaMv),
    gain: 1,
  });
  if (generator.id === "fibrillation") {
    return [
      ...fibrillationSignals(model),
      wander(FIBRILLATION_WANDER_SHARE * rhythm.shockAdvisory.peakToPeakMv),
    ];
  }
  if (generator.id === "atrial-flutter") {
    return [
      ...flutterSignals(model, generator.params.atrialRateBpm),
      wander(BASELINE_WANDER_SIGMA_MV),
    ];
  }
  if (generator.id === "atrial-fibrillation") {
    return [...fibrillatorySignals(model), wander(BASELINE_WANDER_SIGMA_MV)];
  }
  return [wander(BASELINE_WANDER_SIGMA_MV)];
}
