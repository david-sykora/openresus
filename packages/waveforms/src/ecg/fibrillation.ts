import type { Rng } from "@openresus/kernel";

import { ZERO_VECTOR, alongLeadII, shiftOffLeadII } from "./heart-vector.js";
import { createWanderingOscillator, oscillatorPhaseAt } from "./wandering-oscillator.js";

import type { DipoleSignal } from "./dipole-signal.js";
import type { HeartVector } from "./heart-vector.js";
import type { FrequencyRange } from "./wandering-oscillator.js";

/** Milliseconds in a second. */
const MS_PER_SECOND = 1000;

/** One component of ventricular fibrillation: its own cycle sequence along its own heart vector. */
export interface FibrillationComponent {
  /** Name of the fork of the rhythm seed that seeds the component. */
  readonly forkLabel: string;
  /** Direction and size in millivolts per millivolt of the cycle sequence. */
  readonly vector: HeartVector;
  /** Factor of the mean frequency of the rhythm, so the components do not beat in step. */
  readonly frequencyFactor: number;
}

/**
 * The components of ventricular fibrillation (CS-01). The first is the signal of
 * lead II and the only one lead II sees (lead II exactly 1), so lead II keeps every
 * amplitude and frequency rule; the other two are perpendicular to lead II. As lines the
 * three vectors are 61 to 84 degrees apart and the volume they span is 0.78 of the product of
 * their lengths, so the twelve leads show three different mixes of the cycle sequences instead
 * of scaled copies of one.
 */
export const FIBRILLATION_COMPONENTS: readonly FibrillationComponent[] = [
  {
    forkLabel: "fibrillation",
    vector: shiftOffLeadII(alongLeadII(1), -0.32, -0.4),
    frequencyFactor: 1,
  },
  {
    forkLabel: "fibrillation-2",
    vector: shiftOffLeadII(ZERO_VECTOR, 0.05, -0.7),
    frequencyFactor: 1.12,
  },
  {
    forkLabel: "fibrillation-3",
    vector: shiftOffLeadII(ZERO_VECTOR, -0.95, 0.45),
    frequencyFactor: 0.9,
  },
];

/** Fibrillation with a peak-to-peak amplitude above this value (in millivolts) is coarse. */
export const COARSE_ABOVE_MV = 0.5;

/** Fibrillation with a peak-to-peak amplitude below this value (in millivolts) is fine. */
export const FINE_BELOW_MV = 0.3;

/** Coarse, in-between ("default") or fine fibrillation. */
export type FibrillationClass = "coarse" | "default" | "fine";

/** How irregular a class of fibrillation looks, as data. */
export interface FibrillationProfile {
  /** Largest deviation of the mean frequency from its centre, relative to 5 Hz (the mean walks slowly). */
  readonly frequencySpread: number;
  /** Depth of the amplitude variation of the cycles: the weakest cycles have `1 - depth` of the target. */
  readonly envelopeDepth: number;
}

/** Profile of coarse fibrillation: tall, comparatively regular waves. */
export const COARSE_PROFILE: FibrillationProfile = {
  frequencySpread: 0.04,
  envelopeDepth: 0.65,
};

/** Profile of fibrillation between coarse and fine. */
export const DEFAULT_PROFILE: FibrillationProfile = {
  frequencySpread: 0.06,
  envelopeDepth: 0.7,
};

/** Profile of fine fibrillation: low, more irregular waves. */
export const FINE_PROFILE: FibrillationProfile = {
  frequencySpread: 0.08,
  envelopeDepth: 0.75,
};

/**
 * Mean frequency of fibrillation in hertz when the rhythm has no rate; the
 * catalogue's fibrillation runs at 300 per minute.
 */
export const DEFAULT_FIBRILLATION_HZ = 5;

/** Range the centre of the mean frequency is limited to, in hertz. */
const CENTRE_HZ_RANGE: FrequencyRange = { lowHz: 4.4, highHz: 5.6 };

/** Reference frequency of the spread of the profile in hertz. */
const SPREAD_REFERENCE_HZ = 5;

/** Rates of the slow movements of the mean frequency in hertz (periods of 2 to 20 s). */
const MEAN_WALK_RATE_HZ: FrequencyRange = { lowHz: 0.05, highHz: 0.5 };

/**
 * Largest displacement of the start of a cycle in cycles: a cycle lasts 0.68 to
 * 1.32 of the mean cycle, which in practice is 130 to 280 ms (120 to 280 ms is
 * the budget).
 */
const START_JITTER_CYCLES = 0.16;

/** Cycles in a block; the strongest cycle of every block has the full amplitude. */
const BLOCK_CYCLES = 6;

/** Largest share of the target a cycle may reach on one side of the baseline. */
const SIDE_LIMIT = 0.5;

/** Range of the share of the positive lobe in a cycle, before the limit of the side. */
const POSITIVE_SHARE_RANGE: FrequencyRange = { lowHz: 0.25, highHz: 0.75 };

/** Range of the ratio of the fall to the rise of a cycle (moves the zero crossing within the cycle). */
const FALL_TO_RISE_RANGE: FrequencyRange = { lowHz: 0.45, highHz: 2.2 };

/** Largest skew of the lobes within a cycle (shifts the zero crossing and the peaks). */
const MAX_SKEW = 0.45;

/** Share of the cycles that get a notch, and its depth and width (in cycles). */
const NOTCH_SHARE = 0.35;
const NOTCH_DEPTH = 0.22;
const NOTCH_WIDTH = 0.07;

/** Rates of the movements of the amplitude walk in radians per cycle (periods of 30 to 160 cycles, 6 to 30 s). */
const AMPLITUDE_WALK_RATE: FrequencyRange = { lowHz: 0.04, highHz: 0.7 };

/** Size of the cycle to cycle scatter of the amplitude walk (0 to 1). */
const AMPLITUDE_SCATTER = 0.3;

/** Level of the amplitude walk per standard deviation of the walk (the range is 0 to 1). */
const AMPLITUDE_WALK_GAIN = 0.3;

/** Power the level of the walk is raised to: above 1, most cycles are weak and a few strong. */
const AMPLITUDE_SHARPNESS = 3;

/** Number of movements in the amplitude walk. */
const AMPLITUDE_STEPS = 20;

/** Number of cycles whose shapes are kept at a time. */
const CYCLE_CACHE_SIZE = 256;

/**
 * Class of fibrillation of a peak-to-peak amplitude.
 *
 * @param peakToPeakMv - Peak-to-peak amplitude in millivolts.
 * @returns `coarse` above {@link COARSE_ABOVE_MV}, `fine` below
 *   {@link FINE_BELOW_MV}, otherwise `default`.
 */
export function classifyFibrillation(peakToPeakMv: number): FibrillationClass {
  if (peakToPeakMv > COARSE_ABOVE_MV) {
    return "coarse";
  }
  return peakToPeakMv < FINE_BELOW_MV ? "fine" : "default";
}

/**
 * Profile of a class of fibrillation.
 *
 * @param fibrillationClass - The class.
 * @returns The profile.
 */
export function profileOf(fibrillationClass: FibrillationClass): FibrillationProfile {
  switch (fibrillationClass) {
    case "coarse":
      return COARSE_PROFILE;
    case "default":
      return DEFAULT_PROFILE;
    case "fine":
      return FINE_PROFILE;
  }
}

/** Settings of {@link createFibrillation}. */
export interface FibrillationOptions {
  /** Mean frequency of the waves in hertz. */
  readonly frequencyHz: number;
  /** Peak-to-peak amplitude of the cycle sequence in millivolts (before the vector). */
  readonly peakToPeakMv: number;
  /** Direction and size of the component. */
  readonly vector: HeartVector;
}

function mix(value: number): number {
  let mixed = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x846ca68b);
  return (mixed ^ (mixed >>> 16)) >>> 0;
}

/** A number in [0, 1) that depends only on the seed, the cycle and the purpose. */
function unitOf(seed: number, cycle: number, purpose: number): number {
  const key = mix(seed ^ Math.imul(cycle | 0, 0x9e3779b1));
  return mix(key ^ Math.imul(purpose + 1, 0x85ebca6b)) / 2 ** 32;
}

/** Purposes of the seeded numbers of a cycle. */
const START = 0;
const SKEW = 1;
const POSITIVE = 2;
const NOTCHED = 3;
const NOTCH_SIDE = 4;
const SCATTER = 5;
const RATIO = 6;

/** A slow sinusoidal movement of the amplitude walk. */
interface AmplitudeMovement {
  readonly rate: number;
  readonly phase: number;
  readonly weight: number;
}

/** What makes one cycle: its amplitude, lobes and notch. */
interface CycleShape {
  readonly startCycles: number;
  readonly amplitude: number;
  readonly positiveShare: number;
  readonly skew: number;
  readonly ratio: number;
  readonly notchCentre: number;
  readonly notchSign: number;
}

function skewedPhase(position: number, skew: number): number {
  return position + (skew * Math.sin(2 * Math.PI * position)) / (2 * Math.PI);
}

/** Phase (0 to 1) of a position in a cycle: the lobes are stretched by the ratio, then skewed. */
function phaseOf(position: number, ratio: number, skew: number): number {
  return skewedPhase(position / (position + (1 - position) * ratio), skew);
}

/** Position in a cycle (0 to 1) at which the phase reaches a value. */
function positionOf(phase: number, ratio: number, skew: number): number {
  let stretched = phase;
  for (let step = 0; step < 4; step += 1) {
    const slope = 1 + skew * Math.cos(2 * Math.PI * stretched);
    stretched -= (skewedPhase(stretched, skew) - phase) / slope;
  }
  return (stretched * ratio) / (1 - stretched + stretched * ratio);
}

function sideLimitedShare(amplitude: number, share: number): number {
  return Math.min(SIDE_LIMIT / amplitude, Math.max(1 - SIDE_LIMIT / amplitude, share));
}

/** Amplitude of the cycles as a function of the cycle number, before the strongest cycles are set to 1. */
type AmplitudeWalk = (cycle: number) => number;

function createAmplitudeWalk(rng: Rng, seed: number, floor: number): AmplitudeWalk {
  const movements: readonly AmplitudeMovement[] = Array.from({ length: AMPLITUDE_STEPS }, () => ({
    rate: Math.exp(
      rng.float(Math.log(AMPLITUDE_WALK_RATE.lowHz), Math.log(AMPLITUDE_WALK_RATE.highHz)),
    ),
    phase: rng.float(0, 2 * Math.PI),
    weight: rng.float(0.5, 1),
  }));
  const spread = Math.sqrt(
    movements.reduce((sum, movement) => sum + (movement.weight * movement.weight) / 2, 0),
  );
  return (cycle) => {
    const walk =
      movements.reduce(
        (sum, move) => sum + move.weight * Math.sin(move.rate * cycle + move.phase),
        0,
      ) / spread;
    const scatter = unitOf(seed, cycle, SCATTER) - 0.5;
    const level = Math.min(
      1,
      Math.max(0, 0.5 + AMPLITUDE_WALK_GAIN * walk + AMPLITUDE_SCATTER * scatter),
    );
    return floor + (1 - floor) * level ** AMPLITUDE_SHARPNESS;
  };
}

/** Start of a cycle in cycles: its number plus a seeded displacement. */
function cycleStartOf(seed: number, cycle: number): number {
  return cycle + (2 * unitOf(seed, cycle, START) - 1) * START_JITTER_CYCLES;
}

function isStrongest(walk: AmplitudeWalk, cycle: number): boolean {
  const first = Math.floor(cycle / BLOCK_CYCLES) * BLOCK_CYCLES;
  const block = Array.from({ length: BLOCK_CYCLES }, (_, offset) => first + offset);
  const strongest = block.reduce((best, candidate) =>
    walk(candidate) > walk(best) ? candidate : best,
  );
  return strongest === cycle;
}

function cycleShapeOf(seed: number, walk: AmplitudeWalk, cycle: number): CycleShape {
  const strongest = isStrongest(walk, cycle);
  const amplitude = strongest ? 1 : walk(cycle);
  const skew = (2 * unitOf(seed, cycle, SKEW) - 1) * MAX_SKEW;
  const ratio =
    FALL_TO_RISE_RANGE.lowHz +
    unitOf(seed, cycle, RATIO) * (FALL_TO_RISE_RANGE.highHz - FALL_TO_RISE_RANGE.lowHz);
  const wantedShare =
    POSITIVE_SHARE_RANGE.lowHz +
    unitOf(seed, cycle, POSITIVE) * (POSITIVE_SHARE_RANGE.highHz - POSITIVE_SHARE_RANGE.lowHz);
  const notchSign = unitOf(seed, cycle, NOTCH_SIDE) < 0.5 ? 1 : -1;
  const notched = !strongest && unitOf(seed, cycle, NOTCHED) < NOTCH_SHARE;
  return {
    startCycles: cycleStartOf(seed, cycle),
    amplitude,
    positiveShare: strongest ? 0.5 : sideLimitedShare(amplitude, wantedShare),
    skew,
    ratio,
    notchCentre: notched ? positionOf(notchSign > 0 ? 0.25 : 0.75, ratio, skew) : Number.NaN,
    notchSign,
  };
}

/** Value of a cycle shape (in units of the target) at a position in the cycle from 0 to 1. */
function cycleValueAt(shape: CycleShape, position: number): number {
  const wave = Math.sin(2 * Math.PI * phaseOf(position, shape.ratio, shape.skew));
  const dip = Number.isNaN(shape.notchCentre)
    ? 0
    : NOTCH_DEPTH *
      Math.exp(-(((position - shape.notchCentre) / NOTCH_WIDTH) ** 2)) *
      (wave * shape.notchSign > 0 ? wave : 0);
  const shaped = wave - dip;
  const share = shaped >= 0 ? shape.positiveShare : 1 - shape.positiveShare;
  return shape.amplitude * share * shaped;
}

/**
 * Creates ventricular fibrillation as a sequence of cycles, built like the
 * beat schedule so that it stays a closed form of time. The cycle count is the
 * phase of a slowly walking mean frequency (4 to 6 Hz); cycle `n` starts a
 * seeded fraction of a cycle off the grid, so cycles last 130 to 280 ms in practice. Each
 * cycle has its own amplitude (from a seeded correlated walk between
 * `1 - depth` and 1 of the target, the strongest cycle of every block of six
 * at 1) and its own smooth biphasic shape (skew of the lobes, share of the
 * positive lobe, a notch on some cycles). No cycle repeats the shape of its
 * neighbours, and since a cycle never reaches beyond half of the target on
 * either side, the peak-to-peak amplitude of any window of 4 s (which holds a
 * full-amplitude cycle) is the target.
 *
 * @param rng - Source of the seeds and of the walks; it is consumed.
 * @param options - Mean frequency, peak-to-peak amplitude and direction.
 * @returns A signal along the given vector.
 */
export function createFibrillation(rng: Rng, options: FibrillationOptions): DipoleSignal {
  const profile = profileOf(classifyFibrillation(options.peakToPeakMv));
  const seed = rng.int(0, 2 ** 32 - 1);
  const mean = createWanderingOscillator(rng, {
    centreHz: Math.min(
      CENTRE_HZ_RANGE.highHz,
      Math.max(CENTRE_HZ_RANGE.lowHz, options.frequencyHz),
    ),
    reachHz: profile.frequencySpread * SPREAD_REFERENCE_HZ,
    walkRateHz: MEAN_WALK_RATE_HZ,
  });
  const walk = createAmplitudeWalk(rng, seed, 1 - profile.envelopeDepth);
  const cache = new Map<number, CycleShape>();
  const shapeOf = (cycle: number): CycleShape => {
    const known = cache.get(cycle);
    if (known !== undefined) {
      return known;
    }
    const shape = cycleShapeOf(seed, walk, cycle);
    if (cache.size >= CYCLE_CACHE_SIZE) {
      cache.clear();
    }
    cache.set(cycle, shape);
    return shape;
  };
  return {
    vector: options.vector,
    valueAt(timeMs: number): number {
      const cycles = oscillatorPhaseAt(mean, timeMs / MS_PER_SECOND) / (2 * Math.PI);
      const first = Math.floor(cycles);
      const cycle =
        cycles < cycleStartOf(seed, first)
          ? first - 1
          : first + Number(cycles >= cycleStartOf(seed, first + 1));
      const shape = shapeOf(cycle);
      const length = cycleStartOf(seed, cycle + 1) - shape.startCycles;
      return options.peakToPeakMv * cycleValueAt(shape, (cycles - shape.startCycles) / length);
    },
  };
}
