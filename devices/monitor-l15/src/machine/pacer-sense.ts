import { refractoryMsForRate, sensedQrsBetween } from "@openresus/waveforms";

import { intrinsicBeatsOf } from "../monitoring/intrinsic-beats.js";
import { pacingOverlayOf } from "./pacer-overlay.js";
import { effectiveRateBpm } from "./pacer-timing.js";

import type { MachineContext } from "./context.js";

/**
 * What the demand logic of the pacer senses (L15-PAC-014, PC17): the intrinsic beats that
 * the pure sensing function gives for the period up to a slot, the ones outside the refractory
 * period. The decision is made at the slot, not when `qrs.detected` arrives.
 */

/**
 * The onsets of the intrinsic QRS complexes that channel 1 senses in a period. Captured complexes
 * of the pacer's own pulses and beats that capture suppresses in the drawn ECG are left out.
 *
 * @param context - The machine context.
 * @param fromMs - Start of the period in milliseconds.
 * @param toMs - End of the period in milliseconds (exclusive).
 * @returns The onsets in ascending order; none without a patient.
 */
export function sensedIntrinsicOnsets(
  context: MachineContext,
  fromMs: number,
  toMs: number,
): readonly number[] {
  if (context.patient === undefined || toMs <= fromMs) {
    return [];
  }
  return sensedQrsBetween({
    fromMs,
    toMs,
    pacing: pacingOverlayOf(context),
    beatsBetween: intrinsicBeatsOf(context.patient.rhythm),
  })
    .filter((qrs) => !qrs.paced)
    .map((qrs) => qrs.atMs);
}

/**
 * The last sensed beat that moves the epoch: beats are taken in order, and a beat inside the
 * refractory period after the last pulse or accepted beat is ignored (PC17).
 *
 * @param onsetsMs - The sensed intrinsic onsets in ascending order.
 * @param lastEventMs - Clock time of the last pulse or accepted beat; `undefined` before the first.
 * @param rateBpm - The set rate in pulses per minute.
 * @param paused - PAUSE is held.
 * @returns The onset of the last accepted beat; `undefined` when every beat is ignored or there is none.
 */
export function lastAcceptedBeatMs(
  onsetsMs: readonly number[],
  lastEventMs: number | undefined,
  rateBpm: number,
  paused: boolean,
): number | undefined {
  const refractoryMs = refractoryMsForRate(effectiveRateBpm(rateBpm, paused));
  let reference = lastEventMs;
  let accepted: number | undefined;
  for (const onsetMs of onsetsMs) {
    if (reference === undefined || onsetMs - reference >= refractoryMs) {
      reference = onsetMs;
      accepted = onsetMs;
    }
  }
  return accepted;
}
