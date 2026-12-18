import type { PlethProfile } from "./pleth-shape.js";

/**
 * The pulse shape as data. No referenced device document states a waveform
 * shape; the pleth follows the numeric targets of `pleth-shape.ts`.
 */

/** Delay of the pleth pulse after the QRS onset in milliseconds (`waveforms.md`: about 200 ms). */
export const PLETH_DELAY_MS = 200;

/**
 * Pleth: upstroke in 0.15 of the beat (80 to 180 ms), a notch 0.125 of
 * the beat after the peak at 75 % of the pulse height, a dicrotic wave 4.5 % of
 * the height above the notch and a nearly linear decline to the foot.
 */
export const PLETH_PROFILE: PlethProfile = {
  kind: "pleth",
  delayMs: PLETH_DELAY_MS,
  riseShare: 0.15,
  minRiseMs: 80,
  maxRiseMs: 180,
  maxRiseBeatShare: 0.3,
  notchDelayShare: 0.125,
  notchLevel: 0.75,
  dipDepth: 0.045,
  dicroticShare: 0.09,
  joinShare: 0.15,
  footShare: 0.06,
};
