import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";

import { createBandNoise } from "./band-noise.js";
import { vectorFromAngles } from "./heart-vector.js";

import type { DipoleSignal } from "./dipole-signal.js";
import type { CprOverlay, MainsOverlay, MotionOverlay } from "./ecg-overlays.js";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/** Milliseconds in a second. */
const MS_PER_SECOND = 1000;

/** Peak of the compression artefact in millivolts at CPR quality 1 (a compression moves the signal by about the size of the QRS). */
export const CPR_MAX_ARTEFACT_MV = 1.5;

/** Relative spread of the size of single compressions (they are never exactly equal). */
export const CPR_AMPLITUDE_SPREAD = 0.15;

/** Standard deviation of the slow motion artefact in millivolts at intensity 1. */
export const MOTION_SLOW_SIGMA_MV = 0.25;

/** Standard deviation of the fast (muscle-like) motion artefact in millivolts at intensity 1. */
export const MOTION_FAST_SIGMA_MV = 0.08;

/** Direction of the compression artefact (the heart is pushed along the long axis of the body, towards the front), a vector of length 1. */
const CPR_VECTOR = vectorFromAngles(1, 95, 70);

/** Direction of electrode motion, a vector of length 1. */
const MOTION_VECTOR = vectorFromAngles(1, 20, 50);

/** Direction of mains pickup: lead II sees the full amplitude, a vector of length 1. */
const MAINS_VECTOR = vectorFromAngles(1, 60, 45);

/** Sinusoids of the slow and fast motion noise. */
const MOTION_COMPONENTS = 8;

/** Peak of {@link compressionShape} over one cycle, used to normalise it. */
const COMPRESSION_SHAPE_PEAK = Math.max(
  ...Array.from({ length: 720 }, (_, step) => Math.abs(compressionShapeRaw(step / 720))),
);

function compressionShapeRaw(position: number): number {
  const turn = 2 * Math.PI * position;
  return Math.sin(turn) + 0.4 * Math.sin(2 * turn) + 0.15 * Math.sin(3 * turn);
}

/**
 * Shape of one compression: a push and a recoil, zero at the start and the
 * end of the cycle so consecutive compressions join without a jump.
 *
 * @param position - Position in the cycle, from 0 up to 1.
 * @returns A value between -1 and 1.
 */
export function compressionShape(position: number): number {
  return compressionShapeRaw(position) / COMPRESSION_SHAPE_PEAK;
}

/**
 * The source of the compression sizes of a rhythm seed. The ECG artefact and
 * the pleth and capnogram channels all draw their compressions from
 * it, so compression `n` has the same relative size in every channel.
 *
 * @param seed - Seed of the current rhythm.
 * @returns The source; fork it per compression, never draw from it.
 */
export function createCompressionRng(seed: number): Rng {
  return createSeededRng(seed).fork("ecg-overlay").fork("cpr");
}

/**
 * Relative size of one compression: 1 plus a seeded scatter of up to
 * {@link CPR_AMPLITUDE_SPREAD}. It depends on the seed and the index alone, so
 * every channel that draws compression `n` gives it the same size.
 *
 * @param rng - Source of the compression sizes; it is not consumed (forked per compression).
 * @param index - Number of the compression, counted from session time 0.
 * @returns The size, between `1 - CPR_AMPLITUDE_SPREAD` and `1 + CPR_AMPLITUDE_SPREAD`.
 */
export function compressionSize(rng: Rng, index: number): number {
  return 1 + CPR_AMPLITUDE_SPREAD * rng.fork(`compression:${String(index)}`).float(-1, 1);
}

/**
 * Creates the chest compression artefact: one push and recoil per compression
 * at the given rate, each with its own seeded size. The size of compression
 * `n` derives from the seed and `n`, so any window gives the same signal.
 *
 * @param rng - Source of the compression sizes; it is not consumed (forked per compression).
 * @param overlay - Rate and quality.
 * @returns A dipole signal.
 */
export function createCprArtefact(rng: Rng, overlay: CprOverlay): DipoleSignal {
  const periodMs = MS_PER_MINUTE / overlay.rateCpm;
  const peakMv = overlay.quality * CPR_MAX_ARTEFACT_MV;
  return {
    vector: CPR_VECTOR,
    valueAt(timeMs: number): number {
      const cycles = timeMs / periodMs;
      const index = Math.floor(cycles);
      return peakMv * compressionSize(rng, index) * compressionShape(cycles - index);
    },
  };
}

/**
 * Creates electrode motion noise: slow baseline swings plus faster muscle-like
 * jitter, both seeded.
 *
 * @param rng - Source of the noise; it is consumed.
 * @param overlay - Intensity.
 * @returns A dipole signal.
 */
export function createMotionNoise(rng: Rng, overlay: MotionOverlay): DipoleSignal {
  const slow = createBandNoise(rng, { lowHz: 0.3, highHz: 3, components: MOTION_COMPONENTS });
  const fast = createBandNoise(rng, { lowHz: 5, highHz: 20, components: MOTION_COMPONENTS });
  return {
    vector: MOTION_VECTOR,
    valueAt(timeMs: number): number {
      return (
        overlay.intensity *
        (MOTION_SLOW_SIGMA_MV * slow.valueAt(timeMs) + MOTION_FAST_SIGMA_MV * fast.valueAt(timeMs))
      );
    },
  };
}

/**
 * Creates mains-like noise: a sinusoid at the mains frequency with a seeded phase.
 *
 * @param rng - Source of the phase; it is consumed.
 * @param overlay - Frequency and amplitude.
 * @returns A dipole signal.
 */
export function createMainsNoise(rng: Rng, overlay: MainsOverlay): DipoleSignal {
  const phase = rng.float(0, 2 * Math.PI);
  const omega = 2 * Math.PI * overlay.frequencyHz;
  return {
    vector: MAINS_VECTOR,
    valueAt(timeMs: number): number {
      return overlay.amplitudeMv * Math.sin(omega * (timeMs / MS_PER_SECOND) + phase);
    },
  };
}
