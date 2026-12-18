import { alongLeadII, shiftOffLeadII } from "./heart-vector.js";
import { RIGHT_BUNDLE_BRANCH_BLOCK_VENTRICULAR_PULSES } from "./template-data-bundle.js";

import type { BeatTemplate, TemplatePulse, WaveName } from "./beat-template.js";

/**
 * Beat templates with a wide QRS of ventricular origin, as data. Every complex is
 * about 1 mV peak to peak in lead II and has a T wave pointing the other way than its main
 * QRS deflection (discordant), as in every wide complex whose depolarisation does not use the
 * normal conduction system. A pulse is written as its lead II voltage at the peak plus a shift
 * off lead II (in the frontal plane towards lead I, and to the front), so the lead II trace
 * of each template is tuned on its own and the other eleven leads follow from the shifts. The
 * numbers came from a numeric fit against the real engine with the criteria of WC-01 to WC-07
 * (design scripts not committed).
 */

/** A pulse timed from the QRS onset (times in QRS durations) in the form of the module comment. */
function qrsPulse(
  wave: WaveName,
  centre: number,
  rise: number,
  fall: number,
  leadIIMv: number,
  towardsLeadIMv: number,
  anteriorMv: number,
): TemplatePulse {
  return {
    wave,
    anchor: "qrsOnset",
    centre,
    rise,
    fall,
    vector: shiftOffLeadII(alongLeadII(leadIIMv), towardsLeadIMv, anteriorMv),
  };
}

/** A T pulse timed from the QRS end (times in milliseconds at a beat interval of one second). */
function tPulse(
  centre: number,
  rise: number,
  fall: number,
  leadIIMv: number,
  towardsLeadIMv: number,
  anteriorMv: number,
): TemplatePulse {
  return {
    wave: "t",
    anchor: "qrsEnd",
    centre,
    rise,
    fall,
    vector: shiftOffLeadII(alongLeadII(leadIIMv), towardsLeadIMv, anteriorMv),
  };
}

/**
 * Ventricular beat of an idioventricular rhythm: a left-bundle-branch-block-like complex with an
 * inferior axis (about +60 degrees), as from a focus in the outflow tract. It is a broad
 * upright R in II, III, aVF and V6 and a QS in V1 and V2, followed by an isoelectric segment
 * and a discordant T wave (negative in II).
 */
export const VENTRICULAR_TEMPLATE: BeatTemplate = {
  id: "ventricular",
  pulses: [
    qrsPulse("r", 0.239, 0.103, 0.112, 0.176, -0.028, -0.502),
    qrsPulse("r", 0.525, 0.193, 0.134, 0.659, -0.184, -0.455),
    qrsPulse("r", 0.576, 0.134, 0.167, 0.354, 0.126, -0.236),
    tPulse(155.662, 73.93, 78.159, -0.284, 0.067, 0.269),
  ],
};

/**
 * Beat of monomorphic ventricular tachycardia (and the complex that polymorphic VT rotates): a
 * loop of three QRS pulses that turns in 3-D, right-bundle-branch-block-like (positive in V1,
 * deep S in V6) with a left superior axis (about -65 degrees), followed by a discordant T wave
 * that fills the rest of the cycle. In lead II the QRS is one smooth negative lobe and the T a
 * positive lobe, so the trace has one maximum and one minimum per complex and no isoelectric
 * segment at 150 beats per minute or more.
 */
export const VENTRICULAR_TACHYCARDIA_TEMPLATE: BeatTemplate = {
  id: "ventricular-tachycardia",
  pulses: [
    qrsPulse("r", 0.135, 0.081, 0.261, -0.172, 0.723, 0.182),
    qrsPulse("r", 0.533, 0.134, 0.144, -0.271, 0.408, 0.4),
    qrsPulse("r", 0.616, 0.21, 0.146, -0.144, -0.341, 0.999),
    tPulse(79.406, 81.053, 109.083, 0.453, -0.367, -0.285),
  ],
};

/**
 * Ventricular escape beat of a complete AV block: the QRS and T pulses of the right
 * bundle-branch block, stretched to the QRS duration of the beat (WC-05).
 */
export const ESCAPE_TEMPLATE: BeatTemplate = {
  id: "escape",
  pulses: RIGHT_BUNDLE_BRANCH_BLOCK_VENTRICULAR_PULSES,
};

/**
 * Paced beat: right ventricular apical pacing, a left-bundle-branch-block-like complex with a
 * left superior axis (about -60 degrees): QS in V1 and V2, positive in I and aVL, negative in
 * II, III and aVF, with a discordant ST-T. The pace spike is the overlay's, not a pulse.
 */
export const PACED_TEMPLATE: BeatTemplate = {
  id: "paced",
  pulses: [
    qrsPulse("r", 0.187, 0.099, 0.208, -0.587, 0.699, -0.021),
    qrsPulse("r", 0.354, 0.134, 0.155, -0.482, 0.253, -0.442),
    qrsPulse("r", 0.617, 0.159, 0.146, -0.176, 0.677, -1.144),
    tPulse(110.107, 51.914, 79.984, 0.31, -0.315, 0.168),
  ],
};
