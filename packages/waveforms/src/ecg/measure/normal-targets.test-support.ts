import type { EcgLead } from "../ecg-lead.js";
import type { LeadMeasures } from "./beat-measures.test-support.js";

/**
 * The normal 12-lead targets of `docs/architecture/twelve-lead.md` section 3: percentiles of
 * adult men with a normal ECG (open PTB-XL data, CC BY 4.0), in millivolts. Test data; the
 * normal template and every change that must keep it intact are measured against it.
 */

/** The measurements of the target table. */
export type TargetMeasure = "R" | "S" | "T" | "ST at J" | "ST80";

/** The 5th percentile, the median and the 95th percentile of one measurement in one lead. */
export interface TargetRange {
  readonly p5Mv: number;
  readonly medianMv: number;
  readonly p95Mv: number;
}

/** The allowed interval of one measurement. */
export interface TargetWindow {
  readonly lowMv: number;
  readonly highMv: number;
}

/** The measurements of the table in the order of its columns. */
export const TARGET_MEASURES: readonly TargetMeasure[] = ["R", "S", "T", "ST at J", "ST80"];

/** Share of the median that R, S and T may differ by when the median is large enough (25 %). */
export const MEDIAN_TOLERANCE = 0.25;

/**
 * Share of the median that R in V5 and V6 may lie below it (35 %): the limb leads
 * are Einthoven units and the chest leads Dower rows, so a simple QRS in lead III needs these two
 * R waves lower than a 25 % margin allows (`docs/architecture/twelve-lead.md` section 7).
 */
export const WIDE_R_LOW_TOLERANCE = 0.35;

/** Smallest median magnitude in millivolts that is held to the 25 % rule. */
export const TOLERANCE_MIN_MEDIAN_MV = 0.1;

function range(p5Mv: number, medianMv: number, p95Mv: number): TargetRange {
  return { p5Mv, medianMv, p95Mv };
}

function row(
  r: TargetRange,
  s: TargetRange,
  t: TargetRange,
  stJ: TargetRange,
  st80: TargetRange,
): Readonly<Record<TargetMeasure, TargetRange>> {
  return { R: r, S: s, T: t, "ST at J": stJ, ST80: st80 };
}

/** Section 3 of `twelve-lead.md`. */
export const NORMAL_TARGETS: Readonly<
  Record<EcgLead, Readonly<Record<TargetMeasure, TargetRange>>>
> = {
  I: row(
    range(0.36, 0.77, 1.31),
    range(-0.29, -0.05, 0),
    range(0.1, 0.22, 0.41),
    range(-0.03, 0.01, 0.05),
    range(-0.01, 0.03, 0.09),
  ),
  II: row(
    range(0.35, 0.8, 1.53),
    range(-0.32, -0.04, 0),
    range(0.13, 0.26, 0.47),
    range(-0.03, 0.01, 0.06),
    range(-0.01, 0.04, 0.1),
  ),
  III: row(
    range(0.03, 0.2, 1.09),
    range(-0.88, -0.13, 0),
    range(-0.14, 0.05, 0.23),
    range(-0.03, 0, 0.04),
    range(-0.04, 0, 0.05),
  ),
  aVR: row(
    range(0, 0.04, 0.2),
    range(-1.14, 0, 0),
    range(-0.41, -0.24, -0.13),
    range(-0.05, -0.01, 0.02),
    range(-0.09, -0.04, 0.01),
  ),
  aVL: row(
    range(0.06, 0.43, 1.02),
    range(-0.49, -0.07, 0),
    range(-0.05, 0.09, 0.25),
    range(-0.03, 0, 0.03),
    range(-0.02, 0.01, 0.06),
  ),
  aVF: row(
    range(0.05, 0.45, 1.29),
    range(-0.43, -0.05, 0),
    range(-0.01, 0.15, 0.33),
    range(-0.03, 0.01, 0.05),
    range(-0.02, 0.02, 0.07),
  ),
  V1: row(
    range(0.03, 0.16, 0.43),
    range(-1.44, -0.81, -0.23),
    range(-0.15, 0.08, 0.3),
    range(0, 0.04, 0.09),
    range(-0.01, 0.05, 0.13),
  ),
  V2: row(
    range(0.16, 0.55, 1.28),
    range(-2.23, -1.17, -0.46),
    range(0.2, 0.55, 0.99),
    range(0.01, 0.09, 0.2),
    range(0.06, 0.17, 0.34),
  ),
  V3: row(
    range(0.34, 0.99, 2),
    range(-1.8, -0.93, -0.29),
    range(0.26, 0.58, 1.02),
    range(-0.01, 0.07, 0.17),
    range(0.04, 0.15, 0.31),
  ),
  V4: row(
    range(0.76, 1.59, 2.68),
    range(-1.22, -0.53, 0),
    range(0.21, 0.47, 0.88),
    range(-0.03, 0.03, 0.11),
    range(0.01, 0.09, 0.21),
  ),
  V5: row(
    range(0.85, 1.52, 2.38),
    range(-0.64, -0.2, 0),
    range(0.16, 0.35, 0.68),
    range(-0.04, 0.01, 0.07),
    range(-0.01, 0.05, 0.14),
  ),
  V6: row(
    range(0.62, 1.15, 1.87),
    range(-0.29, 0, 0),
    range(0.11, 0.25, 0.5),
    range(-0.03, 0.01, 0.05),
    range(-0.02, 0.03, 0.09),
  ),
};

/** An edge of a window rounded to a millionth of a millivolt, so that 0.988 is 0.988 and not 0.9880000000000001. */
function roundedEdge(valueMv: number): number {
  const millionth = 1e6;
  return Math.round(valueMv * millionth) / millionth;
}

/**
 * The interval a measurement of the normal beat must lie in: the 5th to the 95th percentile,
 * and for R, S and T with a median of at least 0.1 mV in magnitude also within 25 % of the
 * median (the narrower of the two). R in V5 and V6 may lie 35 % below the median.
 *
 * @param target - The percentiles.
 * @param measure - Which measurement.
 * @param lead - The lead of the target; only V5 and V6 change the window of R.
 * @returns The interval.
 */
export function targetWindow(
  target: TargetRange,
  measure: TargetMeasure,
  lead?: EcgLead,
): TargetWindow {
  const held =
    (measure === "R" || measure === "S" || measure === "T") &&
    Math.abs(target.medianMv) >= TOLERANCE_MIN_MEDIAN_MV;
  if (!held) {
    return { lowMv: target.p5Mv, highMv: target.p95Mv };
  }
  const lowTolerance =
    measure === "R" && (lead === "V5" || lead === "V6") ? WIDE_R_LOW_TOLERANCE : MEDIAN_TOLERANCE;
  const edges = [
    roundedEdge(target.medianMv * (1 - lowTolerance)),
    roundedEdge(target.medianMv * (1 + MEDIAN_TOLERANCE)),
  ];
  return {
    lowMv: Math.max(target.p5Mv, Math.min(...edges)),
    highMv: Math.min(target.p95Mv, Math.max(...edges)),
  };
}

/**
 * The value a lead measurement gives for a column of the table.
 *
 * @param measures - The measurements of the lead.
 * @param measure - Which column.
 * @returns The value in millivolts.
 */
export function measuredValue(measures: LeadMeasures, measure: TargetMeasure): number {
  switch (measure) {
    case "R":
      return measures.rMv;
    case "S":
      return measures.sMv;
    case "T":
      return measures.t.peakMv;
    case "ST at J":
      return measures.stJMv;
    case "ST80":
      return measures.st80Mv;
  }
}
