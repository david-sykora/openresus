import { shiftOffLeadII } from "./heart-vector.js";
import { SINUS_P_PULSES } from "./template-data-narrow.js";

import type { BeatTemplate, TemplatePulse } from "./beat-template.js";
import type { HeartVector } from "./heart-vector.js";

/**
 * Beat templates of the two bundle-branch blocks (sinus beats with a wide QRS), as data. The P
 * wave is the one of the normal beat. Both are tuned in all twelve leads to the criteria of
 * `docs/architecture/waveforms.md` and measured by `ecg/measure/beat-measures.test-support.ts`;
 * lead II shows about 1 mV peak to peak, as for every template.
 */

/** A pulse of a bundle-branch block template in the QRS units of the template. */
function qrsPulse(
  wave: TemplatePulse["wave"],
  centre: number,
  rise: number,
  fall: number,
  vector: HeartVector,
): TemplatePulse {
  return { wave, anchor: "qrsOnset", centre, rise, fall, vector };
}

/** A pulse after the QRS, in milliseconds at a beat interval of one second. */
function repolarisationPulse(
  centre: number,
  rise: number,
  fall: number,
  vector: HeartVector,
): TemplatePulse {
  return { wave: "t", anchor: "qrsEnd", centre, rise, fall, vector };
}

/** The vector of a pulse as the main vector times a share. */
function along(main: HeartVector, share: number): HeartVector {
  return { x: main.x * share, y: main.y * share, z: main.z * share };
}

/**
 * The main vector of the left bundle-branch block: the left ventricle is activated in one slow
 * sweep to the left and to the back, so I, aVL, V5 and V6 show one broad R wave without q and V1
 * to V3 a QS complex. The pulses of the QRS lie along it; the two big ones are moved off it with
 * `shiftOffLeadII` (so lead II keeps its R) to open the loop: the early force points more to the
 * left, the late force to the back and the right, which gives V4 an RS complex and lead III broad
 * lobes (NF-08). A small terminal pulse points down and to the front; the ST segment and
 * the T wave point the other way (discordant).
 */
const LEFT_MAIN: HeartVector = { x: 0.773, y: 0.494, z: -1.237 };

/**
 * Left bundle-branch block (rhythm `bundle-branch-block`): QRS 140 ms, broad R with a notch and
 * no septal q wave in I, aVL, V5 and V6, RS in V4, QS in V1 to V3, a broad lead III, ST segment
 * 10 % to 15 % of the QRS deflection and T wave pointing the other way.
 */
export const BUNDLE_BRANCH_BLOCK_TEMPLATE: BeatTemplate = {
  id: "bundle-branch-block",
  pulses: [
    ...SINUS_P_PULSES,
    qrsPulse("r", 0.14, 0.07, 0.07, along(LEFT_MAIN, 0.047)),
    qrsPulse("r", 0.291, 0.119, 0.139, shiftOffLeadII(along(LEFT_MAIN, 0.797), 0.281, -0.081)),
    qrsPulse("r", 0.656, 0.105, 0.114, shiftOffLeadII(along(LEFT_MAIN, 1.158), -0.19, -0.722)),
    qrsPulse("s", 0.895, 0.071, 0.126, { x: 0.002, y: 0.092, z: 0.033 }),
    repolarisationPulse(-2, 3, 70, shiftOffLeadII(along(LEFT_MAIN, -0.145), 0.018, 0.046)),
    repolarisationPulse(190, 65, 55, shiftOffLeadII(along(LEFT_MAIN, -0.534), -0.069, 0.254)),
  ],
};

/**
 * The ventricular pulses (QRS and T) of the right bundle-branch block. The first part is a
 * normal activation of the septum (a small q in I and V6, an r in V1) and of the left
 * ventricle; the right ventricle follows late and slowly, so a broad terminal vector points to
 * the right and to the front: a wide S in I and V6 and a tall R' in V1 (rsR'). The T wave
 * points to the left and a little back, so it is negative in V1 and V2. The escape beat of a
 * complete AV block uses the same pulses (WC-05).
 */
export const RIGHT_BUNDLE_BRANCH_BLOCK_VENTRICULAR_PULSES: readonly TemplatePulse[] = [
  qrsPulse("q", 0.09, 0.05, 0.06, { x: -0.214, y: 0.3, z: 0.062 }),
  qrsPulse("r", 0.27, 0.09, 0.09, { x: 0.891, y: 0.384, z: -0.06 }),
  qrsPulse("r", 0.43, 0.09, 0.09, { x: 0.375, y: -0.179, z: 0.033 }),
  qrsPulse("r", 0.7, 0.12, 0.12, { x: -0.325, y: -0.122, z: 0.649 }),
  repolarisationPulse(-2, 3, 70, { x: -0.04, y: 0.083, z: -0.061 }),
  repolarisationPulse(190, 65, 55, { x: 0.217, y: -0.055, z: -0.113 }),
];

/** Right bundle-branch block (rhythm `right-bundle-branch-block`): QRS 130 ms, the P wave of the normal beat. */
export const RIGHT_BUNDLE_BRANCH_BLOCK_TEMPLATE: BeatTemplate = {
  id: "right-bundle-branch-block",
  pulses: [...SINUS_P_PULSES, ...RIGHT_BUNDLE_BRANCH_BLOCK_VENTRICULAR_PULSES],
};
