import { pulseValue } from "../pulse-shape.js";

import type { BeatTemplate } from "../beat-template.js";

/** Share of the largest summed QRS pulse below which the QRS is not visible (2 %). */
export const VISIBLE_QRS_SHARE = 0.02;

/** Where the QRS of a template is visible, relative to its onset in milliseconds. */
export interface VisibleQrs {
  /** First visible millisecond (negative when the QRS shows before the onset). */
  readonly startMs: number;
  /** Last visible millisecond. */
  readonly endMs: number;
  /** `endMs - startMs`. */
  readonly widthMs: number;
}

function summedQrsLength(template: BeatTemplate, qrsMs: number, timeMs: number): number {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const pulse of template.pulses) {
    if (
      pulse.anchor === "qrsOnset" &&
      (pulse.wave === "q" || pulse.wave === "r" || pulse.wave === "s")
    ) {
      const weight = pulseValue(
        { centreMs: pulse.centre * qrsMs, riseMs: pulse.rise * qrsMs, fallMs: pulse.fall * qrsMs },
        timeMs,
      );
      x += weight * pulse.vector.x;
      y += weight * pulse.vector.y;
      z += weight * pulse.vector.z;
    }
  }
  return Math.hypot(x, y, z);
}

/**
 * The visible QRS of a template: the time from the first to the last millisecond in which the
 * length of the summed Q, R and S pulses is at least 2 % of its maximum.
 *
 * @param template - The beat template.
 * @param qrsMs - The QRS duration of the beat in milliseconds.
 * @returns Start, end and width relative to the QRS onset.
 * @throws {RangeError} When the template has no QRS pulse.
 */
export function visibleQrs(template: BeatTemplate, qrsMs: number): VisibleQrs {
  const fromMs = -Math.ceil(qrsMs);
  const toMs = Math.ceil(2 * qrsMs);
  const times = Array.from({ length: toMs - fromMs + 1 }, (_, offset) => fromMs + offset);
  const lengths = times.map((timeMs) => summedQrsLength(template, qrsMs, timeMs));
  const threshold = VISIBLE_QRS_SHARE * Math.max(...lengths);
  if (!(threshold > 0)) {
    throw new RangeError(`Template ${template.id} has no QRS pulse`);
  }
  const visible = times.filter((_, index) => (lengths.at(index) ?? 0) >= threshold);
  const startMs = visible.at(0) ?? 0;
  const endMs = visible.at(-1) ?? 0;
  return { startMs, endMs, widthMs: endMs - startMs };
}
