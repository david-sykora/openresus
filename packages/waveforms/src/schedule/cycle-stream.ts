import type { BeatEvent } from "./beat-event.js";
import type { EventStream } from "./event-stream.js";

/** A conduction pattern that repeats after a fixed number of P waves. */
export interface CycleStreamOptions {
  /** Session time of the first P wave in milliseconds. */
  readonly startMs: number;
  /** Distance of two P waves in milliseconds. */
  readonly atrialPeriodMs: number;
  /** Number of P waves in one cycle; the last P wave of a cycle is not conducted. */
  readonly pWavesPerCycle: number;
  /** PR interval in milliseconds of the conducted P wave at a position of the cycle. */
  readonly prMsAt: (position: number) => number;
  /** QRS duration in milliseconds. */
  readonly qrsMs: number;
}

/**
 * Average ventricular period of a cycle with one dropped QRS expressed as the
 * distance of two P waves: a cycle of `pWavesPerCycle` P waves holds
 * `pWavesPerCycle - 1` QRS complexes.
 *
 * @param ventricularPeriodMs - Mean distance of two QRS complexes in milliseconds.
 * @param pWavesPerCycle - P waves per cycle, at least 2.
 * @returns The distance of two P waves in milliseconds.
 */
export function atrialPeriodOfCycle(ventricularPeriodMs: number, pWavesPerCycle: number): number {
  return (ventricularPeriodMs * (pWavesPerCycle - 1)) / pWavesPerCycle;
}

/**
 * Creates the stream of a second-degree AV block: P waves at a regular
 * distance, every cycle ends with a P wave whose QRS is dropped. A conducted
 * beat starts its QRS after the PR interval of its position in the cycle.
 *
 * @param options - Cycle and timing.
 * @returns The stream; its grid points are the P waves.
 */
export function createCycleStream(options: CycleStreamOptions): EventStream {
  const { startMs, atrialPeriodMs, pWavesPerCycle, prMsAt, qrsMs } = options;
  const droppedPosition = pWavesPerCycle - 1;
  const maxPrMs = Math.max(
    ...Array.from({ length: droppedPosition }, (_, position) => prMsAt(position)),
  );
  return {
    startMs,
    periodMs: atrialPeriodMs,
    minOffsetMs: 0,
    maxOffsetMs: maxPrMs,
    patternLength: pWavesPerCycle,
    eventAt: (index: number): BeatEvent => {
      const pWaveAt = Math.round(startMs + index * atrialPeriodMs);
      const position = index % pWavesPerCycle;
      if (position === droppedPosition) {
        return {
          at: pWaveAt,
          kind: "sinus",
          qrsMs: 0,
          conducted: false,
          beatIndex: index,
          pWaveAt,
        };
      }
      const at = Math.round(startMs + index * atrialPeriodMs + prMsAt(position));
      return { at, kind: "sinus", qrsMs, conducted: true, beatIndex: index, pWaveAt };
    },
  };
}

/**
 * Creates the stream of P waves of a complete AV block: regular and without a
 * QRS, because the ventricles beat on their own (see the escape stream).
 *
 * @param startMs - Session time of the first P wave in milliseconds.
 * @param atrialPeriodMs - Distance of two P waves in milliseconds.
 * @returns The stream.
 */
export function createAtrialWaveStream(startMs: number, atrialPeriodMs: number): EventStream {
  return {
    startMs,
    periodMs: atrialPeriodMs,
    minOffsetMs: 0,
    maxOffsetMs: 0,
    patternLength: 1,
    eventAt: (index: number): BeatEvent => {
      const at = Math.round(startMs + index * atrialPeriodMs);
      return { at, kind: "sinus", qrsMs: 0, conducted: false, beatIndex: index, pWaveAt: at };
    },
  };
}
