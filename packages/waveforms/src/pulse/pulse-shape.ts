/**
 * Shape of one pulse of the pleth channel as a function of the time since its
 * onset and the length of the beat. The shape runs from 0 at its onset to a
 * peak of exactly 1 and back to exactly 0 at the end of the beat; the channel
 * scales it to its own units (the foot is the pleth baseline, the peak the
 * pulse height).
 */

import { plethFraction } from "./pleth-shape.js";

import type { PlethProfile } from "./pleth-shape.js";

/** The shape of a pulse. */
export type PulseProfile = PlethProfile;

/**
 * The shape of a pulse.
 *
 * @param profile - The profile.
 * @param elapsedMs - Time since the onset of the pulse in milliseconds.
 * @param intervalMs - Length of the beat in milliseconds (above 0).
 * @returns A value from 0 to 1: 0 at the onset and from the end of the beat on, and 1 at the peak.
 */
export function pulseFraction(
  profile: PulseProfile,
  elapsedMs: number,
  intervalMs: number,
): number {
  return plethFraction(profile, elapsedMs, intervalMs);
}
