import { ZERO_VECTOR, scaleVector, shiftOffLeadII, vectorFromAngles } from "./heart-vector.js";

import type { BeatTemplate, TemplatePulse } from "./beat-template.js";

/**
 * Beat templates with a narrow QRS, as data. Magnitudes are in millivolts. Lead II is the
 * reference of the amplitude: the QRS is scaled so that its peak-to-peak amplitude in lead II is
 * 1 mV (`amplitudeMv` 1), the P wave is about 0.12 mV and the T wave about 0.3 mV. Every golden
 * snapshot of a narrow rhythm holds lead II; the other eleven leads are tuned to the normal targets
 * of `docs/architecture/twelve-lead.md` section 3 (R-wave progression with the transition at V3,
 * biphasic P in V1, septal q in the lateral leads, upright T in V2 to V6, the physiological J
 * level in V1 to V4) without touching lead II: every vector is a vector of the reference template
 * moved with `shiftOffLeadII`, or a new pulse that lead II does not see (`ZERO_VECTOR` moved).
 * The reference vectors are written as `vectorFromAngles(length, frontalDeg, horizontalDeg)`, the
 * length and the two direction angles of the reference model, and the two numbers of
 * `shiftOffLeadII(base, frontalMv, anteriorMv)` are the tuning. The mean QRS axis is about 30
 * degrees in the frontal plane and the main QRS vector points left, down and a little back.
 * The measurements that pin the targets are `ecg/measure/beat-measures.test-support.ts`.
 *
 * The parts that lead II does not see are fitted to a simple QRS:
 * the frontal and anterior shifts of the QRS pulses and the timing of the new ones give every
 * lead a simple QRS (III rS, I and aVL qRs, V1 to V3 rS or RS without q and r'), the J level
 * pulse carries the physiological J level of V1 to V4 on its own, the sinus P wave is largest
 * in II (P axis about 60 degrees) and the retrograde P of the junctional beat points up and
 * to the left (axis about -80 degrees). The four QRS pulses keep their timing, so lead II
 * of a narrow rhythm stays as it is.
 */

/**
 * The P wave of a sinus beat (shared by the bundle-branch blocks): the reference pulse (lead II) and a late
 * pulse that makes V1 biphasic. Both point down and a little to the left and back, so the P wave is
 * largest in II, I is about 0.65 of it and V3 to V6 are lower (NF-05).
 */
export const SINUS_P_PULSES: readonly TemplatePulse[] = [
  {
    wave: "p",
    anchor: "pOnset",
    centre: 50,
    rise: 20,
    fall: 20,
    vector: shiftOffLeadII(vectorFromAngles(0.13, 60, 40), -0.057, -0.014),
  },
  {
    wave: "p",
    anchor: "pOnset",
    centre: 68,
    rise: 12,
    fall: 14,
    vector: shiftOffLeadII(ZERO_VECTOR, 0.083, -0.057),
  },
];

/**
 * The retrograde P wave of the junctional beat: up and to the left of the reference pulse, lead
 * II unchanged (NF-07).
 */
const RETROGRADE_P: TemplatePulse = {
  wave: "p",
  anchor: "pOnset",
  centre: 50,
  rise: 20,
  fall: 20,
  vector: shiftOffLeadII(vectorFromAngles(0.1, -120, -150), 0.084, 0.11),
};

/**
 * The Q, R and S pulses of a normal narrow QRS and the J level pulse after them (shared by the
 * normal, the junctional and the flutter-conducted beat). The first pulses of Q and R carry lead II;
 * the septal q (a pulse to the right and front), the extra R and S pulses and the J level pulse
 * (a short rise at the end of the QRS that decays into the T wave and gives V1 to V4 their
 * physiological ST level; the terminal s pulse at 0.805 points back and carries none of it) are not seen by lead II.
 */
const NARROW_QRS: readonly TemplatePulse[] = [
  {
    wave: "q",
    anchor: "qrsOnset",
    centre: 0.12,
    rise: 0.07,
    fall: 0.07,
    vector: shiftOffLeadII(vectorFromAngles(0.14, 200, 190), -0.013, -0.106),
  },
  {
    wave: "q",
    anchor: "qrsOnset",
    centre: 0.094,
    rise: 0.05,
    fall: 0.06,
    vector: shiftOffLeadII(ZERO_VECTOR, 0.019, 0.162),
  },
  {
    wave: "r",
    anchor: "qrsOnset",
    centre: 0.216,
    rise: 0.06,
    fall: 0.07,
    vector: shiftOffLeadII(ZERO_VECTOR, -0.234, 0.12),
  },
  {
    wave: "r",
    anchor: "qrsOnset",
    centre: 0.27,
    rise: 0.09,
    fall: 0.09,
    vector: shiftOffLeadII(vectorFromAngles(0.21, 60, 80), 0.22, -0.118),
  },
  {
    wave: "r",
    anchor: "qrsOnset",
    centre: 0.42,
    rise: 0.11,
    fall: 0.13,
    vector: shiftOffLeadII(vectorFromAngles(0.84, 60, -30), 0.37, 0.616),
  },
  {
    wave: "r",
    anchor: "qrsOnset",
    centre: 0.563,
    rise: 0.09,
    fall: 0.1,
    vector: shiftOffLeadII(ZERO_VECTOR, 0.399, -0.779),
  },
  {
    wave: "r",
    anchor: "qrsOnset",
    centre: 0.65,
    rise: 0.08,
    fall: 0.09,
    vector: shiftOffLeadII(ZERO_VECTOR, -0.572, 0.051),
  },
  {
    wave: "s",
    anchor: "qrsOnset",
    centre: 0.7,
    rise: 0.09,
    fall: 0.12,
    vector: shiftOffLeadII(vectorFromAngles(0.2, -150, -160), 0.397, -0.235),
  },
  {
    wave: "s",
    anchor: "qrsOnset",
    centre: 0.805,
    rise: 0.08,
    fall: 0.1,
    vector: shiftOffLeadII(ZERO_VECTOR, -0.178, -0.005),
  },
  {
    wave: "t",
    anchor: "qrsEnd",
    centre: 8,
    rise: 10,
    fall: 51,
    vector: shiftOffLeadII(ZERO_VECTOR, 0.029, 0.095),
  },
];

/**
 * Timing of the main T pulse of a normal beat (the lead II pulse), in milliseconds after the end of
 * the QRS at a beat interval of one second: the peak, and the widths before and after it. The T layer
 * of the ACS pathology is shaped like it and the ST layer runs up to its peak.
 */
export const MAIN_T_CENTRE_MS = 198;
export const MAIN_T_RISE_MS = 56;
export const MAIN_T_FALL_MS = 34;

/**
 * The T wave of a normal beat: the reference pulse (lead II) and an anterior pulse a little
 * earlier (T in V2 to V4).
 */
const NORMAL_T: readonly TemplatePulse[] = [
  {
    wave: "t",
    anchor: "qrsEnd",
    centre: MAIN_T_CENTRE_MS,
    rise: MAIN_T_RISE_MS,
    fall: MAIN_T_FALL_MS,
    vector: shiftOffLeadII(vectorFromAngles(0.3, 45, 0), 0.166, -0.102),
  },
  {
    wave: "t",
    anchor: "qrsEnd",
    centre: 175,
    rise: 50,
    fall: 40,
    vector: shiftOffLeadII(ZERO_VECTOR, -0.128, 0.372),
  },
];

/** The T wave of a flutter-conducted beat: the normal T wave at 0.4 of its size (the flutter waves hide it). */
const FLUTTER_T_SHARE = 0.4;

const NORMAL_U: TemplatePulse = {
  wave: "u",
  anchor: "qrsEnd",
  centre: 360,
  rise: 40,
  fall: 40,
  vector: vectorFromAngles(0.03, 45, 0),
  maxRateBpm: 100,
};

/** Sinus, atrial and supraventricular beats. */
export const NORMAL_TEMPLATE: BeatTemplate = {
  id: "normal",
  pulses: [...SINUS_P_PULSES, ...NARROW_QRS, ...NORMAL_T, NORMAL_U],
};

/** Junctional beat: normal QRS and T, retrograde P wave right after the QRS. */
export const JUNCTIONAL_TEMPLATE: BeatTemplate = {
  id: "junctional",
  pulses: [RETROGRADE_P, ...NARROW_QRS, ...NORMAL_T, NORMAL_U],
};

/** Beat conducted from atrial flutter: normal QRS, small T (the flutter waves hide it), no P wave. */
export const FLUTTER_CONDUCTED_TEMPLATE: BeatTemplate = {
  id: "flutter-conducted",
  pulses: [
    ...NARROW_QRS,
    ...NORMAL_T.map((pulse) => ({ ...pulse, vector: scaleVector(pulse.vector, FLUTTER_T_SHARE) })),
  ],
};
