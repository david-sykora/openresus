import { projectOnLead } from "../heart-vector.js";

import type { BeatTemplate, TemplatePulse } from "../beat-template.js";
import type { EcgLead } from "../ecg-lead.js";

/** Degrees in a half turn: converts the axis to degrees. */
const HALF_TURN_DEG = 180;

/** Area under a bell of height 1 and standard deviation 1 on one side, so a pulse has `SIDE_AREA x (rise + fall)`. */
const SIDE_AREA = Math.sqrt(Math.PI / 2);

/**
 * Whether a pulse belongs to the QRS of a template: a Q, R or S wave timed from the QRS onset
 * (the T wave and the P wave do not count).
 *
 * @param pulse - The pulse.
 * @returns `true` for a QRS pulse.
 */
export function isQrsPulse(pulse: TemplatePulse): boolean {
  return pulse.anchor === "qrsOnset" && ["q", "r", "s"].includes(pulse.wave);
}

/**
 * The net QRS of a lead: the area of its QRS pulses in millivolt milliseconds (the sum of the
 * lead projections of the pulse vectors times the area of their bell), positive for a QRS that
 * points to the lead (WC-01, `docs/architecture/waveforms.md` section "ECG sampling", item "VT
 * complex").
 *
 * @param template - The beat template.
 * @param lead - The lead.
 * @param qrsMs - The QRS duration of the beat in milliseconds.
 * @returns The area in millivolt milliseconds.
 */
export function netQrsMvMs(template: BeatTemplate, lead: EcgLead, qrsMs: number): number {
  return template.pulses
    .filter(isQrsPulse)
    .reduce(
      (sum, pulse) =>
        sum + projectOnLead(pulse.vector, lead) * SIDE_AREA * (pulse.rise + pulse.fall) * qrsMs,
      0,
    );
}

/**
 * The area of the T pulses of a lead (the pulses timed from the end of the QRS) in millivolt
 * milliseconds at a beat interval of one second.
 *
 * @param template - The beat template.
 * @param lead - The lead.
 * @returns The area in millivolt milliseconds.
 */
export function tWaveMvMs(template: BeatTemplate, lead: EcgLead): number {
  return template.pulses
    .filter((pulse) => pulse.wave === "t" && pulse.anchor === "qrsEnd")
    .reduce(
      (sum, pulse) =>
        sum + projectOnLead(pulse.vector, lead) * SIDE_AREA * (pulse.rise + pulse.fall),
      0,
    );
}

/**
 * The frontal QRS axis: `atan2(net aVF, net I)` in degrees, from -180 to 180 (0 points to the
 * left, 90 to the feet).
 *
 * @param template - The beat template.
 * @param qrsMs - The QRS duration of the beat in milliseconds.
 * @returns The axis in degrees.
 */
export function frontalQrsAxisDeg(template: BeatTemplate, qrsMs: number): number {
  return (
    (Math.atan2(netQrsMvMs(template, "aVF", qrsMs), netQrsMvMs(template, "I", qrsMs)) *
      HALF_TURN_DEG) /
    Math.PI
  );
}
