import { DEFAULT_REFRACTORY_MS, PACED_QRS_ONSET_MS, planPacing } from "./pacing.js";
import { EVENT_LOOKAHEAD_MS, EVENT_LOOKBACK_MS } from "./rhythm-render.js";

import type { PacingOverlay } from "./ecg-overlays.js";
import type { PacingPlan, TimeWindow } from "./pacing.js";

/** Longest period asked from the beat schedule in one call, in milliseconds (the schedule allows an hour). */
const ONSET_CHUNK_MS = 1_800_000;

/**
 * QRS onsets of the intrinsic rhythm in a period.
 *
 * @param fromMs - Start of the period in milliseconds.
 * @param toMs - End of the period in milliseconds (exclusive).
 * @returns The onsets in ascending order.
 */
export type OnsetsBetween = (fromMs: number, toMs: number) => readonly number[];

function onsetsOf(onsetsBetween: OnsetsBetween, fromMs: number, toMs: number): readonly number[] {
  const onsets: number[] = [];
  for (let chunkMs = fromMs; chunkMs < toMs; chunkMs += ONSET_CHUNK_MS) {
    onsets.push(...onsetsBetween(chunkMs, Math.min(toMs, chunkMs + ONSET_CHUNK_MS)));
  }
  return onsets;
}

/**
 * Plans the pacing for a window of samples. The plan is the one of the whole
 * overlay, restricted to what can reach the window: it starts at a pulse that
 * does not depend on an earlier one (no pulse within twice the refractory
 * period and the paced onset before it), so the same pulses get the same
 * decisions whatever window is asked.
 *
 * @param overlay - The pacing overlay.
 * @param window - The window of the samples, in milliseconds.
 * @param onsetsBetween - QRS onsets of the intrinsic rhythm.
 * @returns The plan; its complexes and suppression periods cover the window and the time
 *   the beats of the window reach into.
 */
export function planPacingForWindow(
  overlay: PacingOverlay,
  window: TimeWindow,
  onsetsBetween: OnsetsBetween,
): PacingPlan {
  const refractoryMs = overlay.refractoryMs ?? DEFAULT_REFRACTORY_MS;
  const pulsesMs = [...overlay.pulseTimesMs].sort((first, second) => first - second);
  const reachFromMs = window.fromMs - EVENT_LOOKBACK_MS - refractoryMs;
  const reachToMs = window.toMs + EVENT_LOOKAHEAD_MS;
  const firstReached = pulsesMs.findIndex((pulseMs) => pulseMs >= reachFromMs);
  const endIndex = pulsesMs.findIndex((pulseMs) => pulseMs >= reachToMs);
  const end = endIndex < 0 ? pulsesMs.length : endIndex;
  if (firstReached < 0 || firstReached >= end) {
    return planPacing(overlay, [], { firstIndex: 0, endIndex: 0 });
  }
  let first = firstReached;
  while (
    first > 0 &&
    (pulsesMs.at(first) ?? 0) - (pulsesMs.at(first - 1) ?? 0) <
      2 * refractoryMs + PACED_QRS_ONSET_MS
  ) {
    first -= 1;
  }
  const startMs = (pulsesMs.at(first) ?? reachFromMs) - refractoryMs;
  return planPacing(overlay, onsetsOf(onsetsBetween, startMs, reachToMs), {
    firstIndex: first,
    endIndex: end,
  });
}
