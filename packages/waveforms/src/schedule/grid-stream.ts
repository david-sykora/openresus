import { createDisplacement } from "./displacement.js";

import type { BeatEvent, BeatKind } from "./beat-event.js";
import type { EventStream } from "./event-stream.js";

/** Milliseconds in a minute: converts a rate in beats per minute to a period. */
const MS_PER_MINUTE = 60_000;

/** No P wave belongs to the beat. */
export interface NoPWave {
  readonly placement: "none";
}

/** The P wave starts `prMs` before the QRS (the grid marks the P wave). */
export interface PWaveBeforeQrs {
  readonly placement: "before";
  readonly prMs: number;
}

/** A retrograde P wave follows directly after the QRS (the grid marks the QRS). */
export interface PWaveAfterQrs {
  readonly placement: "after";
}

/** Where the P wave of a beat lies relative to its QRS. */
export type PWavePlacement = NoPWave | PWaveBeforeQrs | PWaveAfterQrs;

/** A stream of similar beats on a regular, slightly displaced grid. */
export interface GridStreamOptions {
  /** Session time of the first beat in milliseconds. */
  readonly startMs: number;
  /** Seed of the rhythm. */
  readonly seed: number;
  /** Distance of the grid in milliseconds. */
  readonly periodMs: number;
  /** Relative standard deviation of the beat interval from beat-to-beat noise. */
  readonly noiseVariability: number;
  /** Relative standard deviation of the beat interval from respiration. */
  readonly respiratoryVariability: number;
  /** Origin of the beats. */
  readonly kind: BeatKind;
  /** QRS duration in milliseconds. */
  readonly qrsMs: number;
  /** Whether the QRS is conducted from an atrial impulse. */
  readonly conducted: boolean;
  /** Where the P wave lies. */
  readonly pWave: PWavePlacement;
}

/**
 * Converts a rate to the distance of two beats.
 *
 * @param rateBpm - Rate in beats per minute, positive.
 * @returns The period in milliseconds.
 */
export function periodOfRate(rateBpm: number): number {
  return MS_PER_MINUTE / rateBpm;
}

function offsetOfPWave(pWave: PWavePlacement): number {
  return pWave.placement === "before" ? pWave.prMs : 0;
}

function buildEvent(options: GridStreamOptions, gridMs: number, beatIndex: number): BeatEvent {
  const { pWave, kind, qrsMs, conducted } = options;
  switch (pWave.placement) {
    case "none":
      return { at: Math.round(gridMs), kind, qrsMs, conducted, beatIndex };
    case "before":
      return {
        at: Math.round(gridMs + pWave.prMs),
        kind,
        qrsMs,
        conducted,
        beatIndex,
        pWaveAt: Math.round(gridMs),
      };
    case "after":
      return {
        at: Math.round(gridMs),
        kind,
        qrsMs,
        conducted,
        beatIndex,
        pWaveAt: Math.round(gridMs + qrsMs),
      };
  }
}

/**
 * Creates a stream of beats that all look alike and lie on a regular grid
 * moved by seeded respiratory and beat-to-beat variability. Index 0 lies
 * exactly on the grid, so the rhythm starts with a beat at its start time.
 *
 * @param options - Grid, variability and beat description.
 * @returns The stream.
 */
export function createGridStream(options: GridStreamOptions): EventStream {
  const displacement = createDisplacement({
    seed: options.seed,
    periodMs: options.periodMs,
    noiseVariability: options.noiseVariability,
    respiratoryVariability: options.respiratoryVariability,
  });
  const offsetMs = offsetOfPWave(options.pWave);
  return {
    startMs: options.startMs,
    periodMs: options.periodMs,
    minOffsetMs: offsetMs - displacement.limitMs,
    maxOffsetMs: offsetMs + displacement.limitMs,
    patternLength: 1,
    eventAt: (index: number): BeatEvent =>
      buildEvent(
        options,
        options.startMs + index * options.periodMs + displacement.shiftMs(index),
        index,
      ),
  };
}
