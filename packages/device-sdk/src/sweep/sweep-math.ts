import type { SweepConfig } from "./sweep-types.js";

/** Tolerance, in samples, that keeps times that sit exactly on the sample grid from rounding to the wrong sample. */
const GRID_EPSILON = 1e-9;

/** Sweep speed in logical px per millisecond (`speedMmPerS * pxPerMm / 1000`). */
export function sweepSpeedPxPerMs(config: SweepConfig): number {
  return (config.speedMmPerS * config.pxPerMm) / 1000;
}

/** Time the write point needs to cross the whole rectangle once, in ms. */
export function sweepPeriodMs(config: SweepConfig): number {
  return config.rect.width / sweepSpeedPxPerMs(config);
}

/** The remainder of `value / modulus` in the range `0..modulus` (never negative). */
export function wrap(value: number, modulus: number): number {
  const remainder = value % modulus;
  return remainder < 0 ? remainder + modulus : remainder;
}

/**
 * Distance the write point has travelled since `originMs`, in px, without
 * wrapping (it grows by one rectangle width per sweep).
 */
export function travelledPx(config: SweepConfig, nowMs: number): number {
  return (nowMs - config.originMs) * sweepSpeedPxPerMs(config);
}

/**
 * Position of the write point at `nowMs` in px from the left edge of the
 * rectangle: `((nowMs - originMs) * speed) mod width`.
 */
export function writePositionPx(config: SweepConfig, nowMs: number): number {
  return wrap(travelledPx(config, nowMs), config.rect.width);
}

/** Index of the last sample on the grid whose time is not after `ms`. */
export function sampleIndexAtOrBefore(ms: number, sampleRateHz: number): number {
  return Math.floor((ms * sampleRateHz) / 1000 + GRID_EPSILON);
}

/** Index of the first sample on the grid whose time is not before `ms`. */
export function sampleIndexAtOrAfter(ms: number, sampleRateHz: number): number {
  return Math.ceil((ms * sampleRateHz) / 1000 - GRID_EPSILON);
}

/** Time of the sample with the given grid index, in ms. */
export function sampleTimeMs(index: number, sampleRateHz: number): number {
  return (index * 1000) / sampleRateHz;
}

/**
 * Vertical position (in the rectangle's coordinates) of a waveform value:
 * `baselineY - value * gain`, limited to `minY..maxY` and moved by the
 * rectangle's top edge.
 */
export function valueToY(config: SweepConfig, value: number): number {
  const { baselineY, gainPxPerUnit, minY, maxY } = config.mapping;
  const raw = baselineY - value * gainPxPerUnit;
  return config.rect.y + Math.min(Math.max(raw, minY), maxY);
}
