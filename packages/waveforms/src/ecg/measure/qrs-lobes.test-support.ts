import { firstRPeakIndex, indexOfMin } from "./beat-measures.test-support.js";

import type { QrsSpan } from "./beat-measures.test-support.js";

/**
 * Readings of the QRS shape for the simple-QRS rules of the normal beat and the broad lobes of the
 * left bundle-branch block (NF-02 to NF-04, NF-08): the lobes of the QRS with their width
 * at half height, and the terminal r' (`docs/architecture/twelve-lead.md` section 1).
 */

/** Smallest extreme in millivolts in magnitude that makes a part of the QRS a lobe (0.5 mm). */
export const LOBE_THRESHOLD_MV = 0.05;

/** One lobe of the QRS: a part between two sign changes of the signal minus the baseline. */
export interface QrsLobe {
  /** The extreme value of the lobe in millivolts (positive for an R, negative for a Q or S). */
  readonly extremeMv: number;
  /** Time in milliseconds from the first to the last sample around the extreme that is at least half of it. */
  readonly widthAtHalfMs: number;
}

/** A part of the QRS between two sign changes, as indices into the span. */
interface Part {
  readonly first: number;
  readonly last: number;
  readonly peak: number;
}

/** The parts of a span between its sign changes, each with the index of its extreme. */
function partsOf(values: readonly number[]): readonly Part[] {
  const parts: Part[] = [];
  let first = 0;
  let peak = 0;
  let sign = 0;
  for (const [index, value] of values.entries()) {
    const valueSign = Math.sign(value);
    if (valueSign !== 0 && sign !== 0 && valueSign !== sign) {
      parts.push({ first, last: index - 1, peak });
      first = index;
      peak = index;
    }
    if (valueSign !== 0) {
      sign = valueSign;
    }
    if (Math.abs(value) > Math.abs(values.at(peak) ?? 0)) {
      peak = index;
    }
  }
  parts.push({ first, last: values.length - 1, peak });
  return parts;
}

/** Time from the first to the last sample around the peak whose value is at least half of it. */
function widthAtHalfMs(span: QrsSpan, part: Part): number {
  const { values, timesMs } = span;
  const half = Math.abs(values.at(part.peak) ?? 0) / 2;
  const holds = (index: number): boolean => Math.abs(values.at(index) ?? 0) >= half;
  let first = part.peak;
  while (first > part.first && holds(first - 1)) {
    first -= 1;
  }
  let last = part.peak;
  while (last < part.last && holds(last + 1)) {
    last += 1;
  }
  return (timesMs.at(last) ?? 0) - (timesMs.at(first) ?? 0);
}

/**
 * The lobes of a QRS. The span is split at the sign changes of the signal minus the baseline;
 * each part keeps its extreme value; parts whose extreme is smaller than 0.05 mV in magnitude
 * are dropped and the remaining neighbours of the same sign merge (the merged lobe keeps the
 * larger extreme). The number of lobes is the number of phases.
 *
 * @param span - The QRS (from its onset to 8 ms before J, relative to the baseline).
 * @returns The lobes in order, each with its width at half of its extreme.
 */
export function qrsLobesOf(span: QrsSpan): readonly QrsLobe[] {
  const merged: Part[] = [];
  for (const part of partsOf(span.values)) {
    const extreme = span.values.at(part.peak) ?? 0;
    if (Math.abs(extreme) < LOBE_THRESHOLD_MV) {
      continue;
    }
    const before = merged.at(-1);
    const beforeExtreme = span.values.at(before?.peak ?? 0) ?? 0;
    if (before !== undefined && Math.sign(beforeExtreme) === Math.sign(extreme)) {
      const stronger = Math.abs(extreme) > Math.abs(beforeExtreme) ? part.peak : before.peak;
      merged[merged.length - 1] = { first: before.first, last: part.last, peak: stronger };
    } else {
      merged.push(part);
    }
  }
  return merged.map((part) => ({
    extremeMv: span.values.at(part.peak) ?? 0,
    widthAtHalfMs: widthAtHalfMs(span, part),
  }));
}

/**
 * The r': the highest value after the S wave within the QRS (the S is the lowest point after the
 * first R peak, as in `sWaveOf`).
 *
 * @param span - The QRS.
 * @returns The value in millivolts; 0 when nothing positive follows the S.
 */
export function rPrimeOf(span: QrsSpan): number {
  const lowest = indexOfMin(span.values, firstRPeakIndex(span) ?? 0, span.values.length - 1);
  return Math.max(0, ...span.values.slice(lowest + 1));
}
