import type { QrsSpan } from "../measure/beat-measures.test-support.js";

/**
 * A reading of the QRS shape that the Q and R rules need beyond the measures of `measure/`
 * (AM-01): whether a deep deflection is one dip or two.
 */

/** Millimetres per millivolt. */
const MM = 10;

/**
 * The depth at which a dip of the QRS counts, in millimetres (the QS rule reads deflections of
 * 0.5 mm and more, as the lobes).
 */
export const DIP_MM = -0.5;

/**
 * The highest value of the QRS from the first sample at or below -0.5 mm to the lowest sample of the
 * span, in millimetres. A QS complex is one dip when this stays at or below -0.5 mm; a signal that
 * dips, returns above -0.5 mm and dips again before its minimum is W-shaped (AM-01). The range ends
 * at the lowest sample, as the requirement reads: a shallower second dip after the deepest one (a
 * deep Q wave, a return towards the baseline and a small S wave) is not a W.
 *
 * @param span - The QRS from its onset to 8 ms before the J point, relative to the baseline.
 * @returns The value, or `null` when the span never reaches -0.5 mm (there is no dip to check).
 */
export function qrsDipHighMm(span: QrsSpan): number | null {
  const values = Array.from(span.values, (value) => value * MM);
  const first = values.findIndex((value) => value <= DIP_MM);
  if (first < 0) {
    return null;
  }
  const lowest = values.reduce(
    (best, value, index) => (value < (values.at(best) ?? 0) ? index : best),
    0,
  );
  return Math.max(...values.slice(first, lowest + 1));
}
