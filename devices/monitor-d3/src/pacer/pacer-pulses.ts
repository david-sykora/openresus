import { PACER_KEPT_MS } from "./pacer-model.js";
import { withOverlay, withPulse } from "./pacer-overlay.js";
import { pulseDueMs } from "./pacer-timing.js";

import type { PacerState } from "./pacer-model.js";

/** What a pulse reads of the world: the clock time and the capture flag of the latest snapshot (D3-PAC-037). */
export interface PacerInput {
  readonly nowMs: number;
  readonly captured: boolean;
}

/**
 * At most this many pulses are delivered by one call. Every pulse moves its due time forward by at
 * least one escape interval (at least 285 ms), so a call delivers at most 106 of them (the history
 * of 30 s); the bound only keeps a corrupted state from looping.
 */
export const MAX_PULSES_PER_CALL = 512;

/** How the time of a delivered pulse is taken: the time it was due (a wake-up), or the clock time (a change made it due at once). */
export type PulseStamp = "due" | "now";

/**
 * Delivers every pulse that is due at or before the clock time (D3-PAC-031, D3-PAC-032): in `due`
 * stamp each pulse is recorded at its due time, so a late timer does not move the rate; in `now`
 * stamp at the clock time, which is `at once` for a due time that a start or a change of the rate,
 * the mode or `4:1` brought into the past (D3-PAC-032, D3-PAC-025). A due time older than the
 * history is not replayed. The loop makes progress with each pulse and ends at the bound; a
 * corrupted state that reaches it records one pulse at the clock time and stops.
 *
 * @param state - The pacer state.
 * @param input - The clock time and the capture flag.
 * @param stamp - Which time the delivered pulses get.
 * @returns The state; the same one when nothing was due.
 */
export function deliverDue(state: PacerState, input: PacerInput, stamp: PulseStamp): PacerState {
  let current = state;
  for (let count = 0; count < MAX_PULSES_PER_CALL; count += 1) {
    const due = pulseDueMs(current);
    if (due === undefined || due > input.nowMs) {
      return current === state ? state : withOverlay(current);
    }
    const atMs = stamp === "now" ? input.nowMs : Math.max(due, input.nowMs - PACER_KEPT_MS);
    current = {
      ...current,
      lastPulseAtMs: atMs,
      pulses: withPulse(current.pulses, { atMs, captured: input.captured }),
    };
  }
  return withOverlay({
    ...current,
    lastPulseAtMs: input.nowMs,
    pulses: withPulse(current.pulses, { atMs: input.nowMs, captured: input.captured }),
  });
}

/**
 * The time of the next wake-up of the pacer: the next pulse, never at or before the clock time (a
 * due pulse is delivered by the call that is running, and a time in the past after a corrupted state
 * must not make a timer of zero length).
 *
 * @param state - The pacer state.
 * @param nowMs - The clock time.
 * @returns The clock time of the next wake-up, or `undefined` while stopped.
 */
export function pacerDeadline(state: PacerState, nowMs: number): number | undefined {
  const due = pulseDueMs(state);
  return due === undefined ? undefined : Math.max(due, nowMs + 1);
}
