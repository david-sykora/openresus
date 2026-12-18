import { qWaveOf } from "./beat-measures.test-support.js";
import { qrsLobesOf, rPrimeOf } from "./qrs-lobes.test-support.js";

import type { QrsSpan } from "./beat-measures.test-support.js";

/**
 * The simple-QRS rules of the normal beat (NF-02 to NF-05) as pure checks over the QRS
 * span of a lead and the frontal P axis, shared by the tests of the normal template and by the
 * tests of these readings (`docs/architecture/twelve-lead.md` section 7, row "Normal").
 */

/** Most QRS lobes of 0.05 mV or more a lead of the normal beat has (NF-02). */
export const MAX_QRS_LOBES = 3;

/** Smallest r' in lead III that counts as an R' in millivolts (NF-02): III has none of it. */
export const R_PRIME_III_MV = 0.04;

/** Smallest r' in I, aVL, V1, V2 and V3 that counts in millivolts (NF-02, NF-04). */
export const R_PRIME_MV = 0.05;

/** Smallest q in V2 and V3 that counts in millivolts (NF-03). */
export const Q_V2_V3_MV = 0.03;

/** Lowest frontal P axis of the sinus P wave in degrees (NF-05). */
export const SINUS_P_AXIS_MIN_DEG = 45;

/** Highest frontal P axis of the sinus P wave in degrees (NF-05). */
export const SINUS_P_AXIS_MAX_DEG = 65;

/**
 * Whether a QRS has at most three lobes.
 *
 * @param span - The QRS of a lead.
 * @returns `true` for a simple QRS.
 */
export function hasSimpleQrs(span: QrsSpan): boolean {
  return qrsLobesOf(span).length <= MAX_QRS_LOBES;
}

/**
 * Whether a QRS is rS, as lead III of the normal beat: an r, then an S, and no r' of 0.04 mV or more.
 *
 * @param span - The QRS of lead III.
 * @returns `true` for an rS complex.
 */
export function isRsComplex(span: QrsSpan): boolean {
  const lobes = qrsLobesOf(span);
  const [first, second] = lobes;
  return (
    lobes.length === 2 &&
    (first?.extremeMv ?? 0) > 0 &&
    (second?.extremeMv ?? 0) < 0 &&
    rPrimeOf(span) < R_PRIME_III_MV
  );
}

/**
 * Whether a QRS has no r' of a given size.
 *
 * @param span - The QRS of a lead.
 * @param limitMv - The smallest r' that is not allowed, in millivolts.
 * @returns `true` when the r' is below the limit.
 */
export function hasNoRPrime(span: QrsSpan, limitMv: number = R_PRIME_MV): boolean {
  return rPrimeOf(span) < limitMv;
}

/**
 * Whether a QRS has no q of 0.03 mV or deeper (V2 and V3 of the normal beat).
 *
 * @param span - The QRS of a lead.
 * @returns `true` when there is no such q.
 */
export function hasNoDeepSeptalQ(span: QrsSpan): boolean {
  return (qWaveOf(span)?.depthMv ?? 0) < Q_V2_V3_MV;
}

/**
 * Whether a frontal P axis lies in the range of the sinus P wave (45 to 65 degrees, both included).
 *
 * @param axisDeg - The axis in degrees.
 * @returns `true` inside the range.
 */
export function isSinusPAxis(axisDeg: number): boolean {
  return axisDeg >= SINUS_P_AXIS_MIN_DEG && axisDeg <= SINUS_P_AXIS_MAX_DEG;
}
