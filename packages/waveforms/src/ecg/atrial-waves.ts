import type { Rng } from "@openresus/kernel";

import { ZERO_VECTOR, alongLeadII, shiftOffLeadII } from "./heart-vector.js";
import {
  createWanderingOscillator,
  oscillatorPhaseAt,
  slowMovement,
} from "./wandering-oscillator.js";

import type { ChestShares, DipoleSignal } from "./dipole-signal.js";
import type { HeartVector } from "./heart-vector.js";

/** Share of the flutter period taken by the steep stroke of the sawtooth. */
const STEEP_STROKE_SHARE = 0.18;

/** Peak-to-peak amplitude of the flutter waves along their dipole, in millivolts (textbook-typical: 0.2 to 0.4 mV in the inferior leads). */
export const FLUTTER_PEAK_TO_PEAK_MV = 0.28;

/** One component of the flutter waves: a sawtooth along a heart vector, delayed against the wave grid. */
export interface FlutterComponent {
  /** Direction and size in millivolts per millivolt of the signal. */
  readonly vector: HeartVector;
  /** Offset of the component against the wave grid in waves (0 to 1); the waves run mirrored in time, so a component with a delay is ahead of the grid by that share. */
  readonly delay: number;
}

/**
 * The components of the flutter waves (CS-03, AW-03 and AW-04): the heart vector
 * runs a loop over every wave. The first is a sawtooth that lead II shows with the factor
 * -0.94, the second leads it by 0.17 of a wave in a direction that lead II does not see (the waves run
 * mirrored in time, see {@link createFlutterWaves}). The waves are negative in II, III and aVF and
 * positive in V1, as in the common type of atrial flutter, and the twelve leads do not repeat one
 * another. The anterior shifts (0.6 and 0.30 mV) raise the F waves of V1
 * to 0.21 mV peak to peak with the positive part 1.6 times the negative one; V2 and V3 are positive,
 * V5 and V6 negative, and the six limb leads are unchanged (lead II 0.263 mV).
 */
export const FLUTTER_COMPONENTS: readonly FlutterComponent[] = [
  { vector: shiftOffLeadII(alongLeadII(-0.94), 0.47, 0.6), delay: 0 },
  { vector: shiftOffLeadII(ZERO_VECTOR, -0.45, 0.3), delay: 0.17 },
];

/**
 * Standard deviation of the fibrillatory waves of atrial fibrillation in
 * millivolts: peak to peak about 0.1 mV in lead II (textbook-typical: 0.05 to
 * 0.15 mV), larger in V1.
 */
export const FIBRILLATORY_SIGMA_MV = 0.02;

/** Band of the fibrillatory waves in hertz (350 to 600 per minute). */
export const FIBRILLATORY_BAND_HZ = { lowHz: 350 / 60, highHz: 600 / 60 } as const;

/** One component of the fibrillatory waves: oscillators along a heart vector. */
export interface FibrillatoryComponent {
  /** Name of the fork of the rhythm seed that seeds the component. */
  readonly forkLabel: string;
  /** Direction and size in millivolts per millivolt of the component (its standard deviation is {@link FIBRILLATORY_SIGMA_MV}). */
  readonly vector: HeartVector;
  /** Number of irregular oscillators that make up the component. */
  readonly oscillators: number;
  /** Near-field term of the component (ADR 0019): millivolts per millivolt of the component added to single chest leads only. */
  readonly nearField: ChestShares;
}

/**
 * The components of the fibrillatory waves (CS-04, AW-01): two sums of wandering
 * oscillators with their own seeds. The first is the signal of lead II (lead II
 * sees it alone and unchanged: 36 oscillators, 0.1 mV peak to peak); the second points to the
 * front, invisible in lead II, and carries the near-field term of ADR 0019: V1 gets 1.0 and V2
 * 0.3 mV per mV of the component on top of their projection, as the right atrium lies close to
 * the V1 electrode and one dipole cannot show it. Peak to peak over 10 s relative to lead II
 * (median over the ten test seeds): V1 1.64 (1.42 to 1.89), V2 0.95, III 1.10, aVF 1.01, aVL 0.64,
 * aVR 0.60, V5 0.41, V6 0.43, I 0.36, V3 0.30, V4 0.23. V1 is the largest lead in every seed, III is
 * larger than I, and the lateral leads show less than lead II, as in recordings of atrial
 * fibrillation.
 */
export const FIBRILLATORY_COMPONENTS: readonly FibrillatoryComponent[] = [
  {
    forkLabel: "fibrillatory",
    vector: shiftOffLeadII(alongLeadII(1), -0.5, -0.1),
    oscillators: 36,
    nearField: {},
  },
  {
    forkLabel: "fibrillatory-2",
    vector: shiftOffLeadII(ZERO_VECTOR, -0.4, 0.45),
    oscillators: 18,
    nearField: { V1: 1, V2: 0.3 },
  },
];

/** Largest deviation of the momentary frequency of one oscillator from its centre in hertz. */
const FIBRILLATORY_REACH_HZ = 0.9;

/** Factor that brings the standard deviation of the evened waves back to the nominal one. */
const EVENING_GAIN = 2.05;

/** Depth of the slow variation of the amplitude of the fibrillatory waves. */
const FIBRILLATORY_ENVELOPE_DEPTH = 0.3;

function smoothStep(share: number): number {
  return share * share * (3 - 2 * share);
}

/** Samples per cycle used to find the mean and the extent of the sawtooth. */
const SHAPE_SAMPLES = 2000;

/** Depth of the trough relative to the height of the peak before the shape is centred. */
const TROUGH_SHARE = 0.25;

function rawSawtooth(phase: number): number {
  if (phase < STEEP_STROKE_SHARE) {
    return -1 + 2 * smoothStep(phase / STEEP_STROKE_SHARE);
  }
  return 1 - (2 * (phase - STEEP_STROKE_SHARE)) / (1 - STEEP_STROKE_SHARE);
}

function skewedSawtooth(phase: number): number {
  const value = rawSawtooth(phase);
  return value >= 0 ? value : TROUGH_SHARE * value;
}

const SKEWED_VALUES: readonly number[] = Array.from({ length: SHAPE_SAMPLES }, (_, step) =>
  skewedSawtooth(step / SHAPE_SAMPLES),
);

const SKEWED_MEAN = SKEWED_VALUES.reduce((sum, value) => sum + value, 0) / SHAPE_SAMPLES;

const SKEWED_EXTENT = Math.max(...SKEWED_VALUES) - Math.min(...SKEWED_VALUES);

/**
 * Shape of one flutter wave before it is drawn: a sawtooth with a steep stroke up to a pointed
 * peak followed by a slow stroke down into a shallow, broad trough ({@link createFlutterWaves}
 * draws it mirrored in time, so the drawn wave starts at the foot of the slow stroke, rises
 * slowly and falls steeply). The mean is
 * zero and the extent (highest minus lowest value) is 2; the peak is larger
 * than the trough, so along a dipole that points away from a lead (leads II,
 * III and aVF) the waves are negative and along one that points to it (V1) they
 * are positive.
 *
 * @param phase - Position in the wave, 0 (start of the steep stroke) up to 1.
 * @returns The value.
 */
export function sawtoothShape(phase: number): number {
  return (2 * (skewedSawtooth(phase) - SKEWED_MEAN)) / SKEWED_EXTENT;
}

/** Settings of {@link createFlutterWaves}. */
export interface FlutterWavesOptions {
  /** Session time at which the rhythm (and so the first flutter wave) starts in milliseconds. */
  readonly startMs: number;
  /** Distance of two flutter waves in milliseconds (the flutter wave period of the beat schedule). */
  readonly periodMs: number;
  /** Peak-to-peak amplitude in millivolts along the vector. */
  readonly peakToPeakMv: number;
  /** One component of {@link FLUTTER_COMPONENTS}: its direction and its offset against the wave grid (ahead of it by the delay). */
  readonly component: FlutterComponent;
}

/**
 * Creates one component of the flutter waves: a sawtooth with one wave every
 * `periodMs` starting at `startMs`, the same grid the beat schedule of an atrial flutter
 * conducts on (the QRS of a conduction ratio `n` falls on every `n`-th wave onset). The wave is
 * mirrored in time (AW-03): it rises slowly through 82 % of the period and falls back
 * steeply, so a lead that sees the dipole negatively (II, III, aVF) descends slowly and returns
 * quickly, the usual picture of the common type; a component with a delay is ahead of the grid by
 * that share of a wave.
 *
 * @param options - Start, period, amplitude and component.
 * @returns A signal along the vector of the component.
 */
export function createFlutterWaves(options: FlutterWavesOptions): DipoleSignal {
  const { vector, delay } = options.component;
  return {
    vector,
    valueAt(timeMs: number): number {
      const position = (timeMs - options.startMs) / options.periodMs + delay;
      return (options.peakToPeakMv / 2) * sawtoothShape(1 - (position - Math.floor(position)));
    },
  };
}

/**
 * Creates one component of the fibrillatory waves of atrial fibrillation: irregular, low
 * baseline activity of 350 to 600 per minute instead of P waves. It is a
 * sum of oscillators with centre frequencies spread over the band and
 * wandering frequencies, under a slow amplitude variation, so it has
 * neither a regular period nor a dominant frequency.
 *
 * @param rng - Source of the oscillators; it is consumed.
 * @param component - Direction and number of oscillators of the component (see {@link FIBRILLATORY_COMPONENTS}).
 * @returns A signal along the vector of the component.
 */
export function createFibrillatoryWaves(rng: Rng, component: FibrillatoryComponent): DipoleSignal {
  const { lowHz, highHz } = FIBRILLATORY_BAND_HZ;
  const count = component.oscillators;
  const oscillators = Array.from({ length: count }, (_, index) => {
    // One oscillator per slice of the band keeps the spectrum even.
    const centreHz = lowHz + ((index + rng.float(0, 1)) / count) * (highHz - lowHz);
    const reachHz = Math.min(FIBRILLATORY_REACH_HZ, centreHz - lowHz, highHz - centreHz);
    return createWanderingOscillator(rng, { centreHz, reachHz });
  });
  const envelope = slowMovement(rng, { lowHz: 0.1, highHz: 0.4 });
  const typicalCrest = Math.sqrt(count);
  const meanLevel = 1 - FIBRILLATORY_ENVELOPE_DEPTH / 2;
  return {
    vector: component.vector,
    nearField: component.nearField,
    valueAt(timeMs: number): number {
      const seconds = timeMs / 1000;
      let sine = 0;
      let cosine = 0;
      for (const oscillator of oscillators) {
        const phase = oscillatorPhaseAt(oscillator, seconds);
        sine += Math.sin(phase);
        cosine += Math.cos(phase);
      }
      // Dividing by the mean of the momentary and the typical amplitude of the sum evens out the waves.
      const crest = Math.hypot(sine, cosine);
      const level =
        1 -
        (FIBRILLATORY_ENVELOPE_DEPTH / 2) *
          (1 + Math.sin(envelope.omega * seconds + envelope.phase));
      return (
        (FIBRILLATORY_SIGMA_MV * EVENING_GAIN * sine * level) /
        (0.5 * (crest + typicalCrest) * meanLevel)
      );
    },
  };
}
