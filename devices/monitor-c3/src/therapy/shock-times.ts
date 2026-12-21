/** Most shock times kept for the shock artefact; the waveform engine takes at most this many in one query. */
export const MAX_SHOCK_TIMES = 1000;

/**
 * The shock times after a shock delivered at a time: the time is added, the oldest are dropped
 * beyond {@link MAX_SHOCK_TIMES} (C3-ECG-036).
 *
 * @param times - The clock times of the shocks delivered so far, oldest first.
 * @param atMs - The clock time of the shock now delivered.
 * @returns The new list.
 */
export function withShockTime(times: readonly number[], atMs: number): readonly number[] {
  return [...times, atMs].slice(-MAX_SHOCK_TIMES);
}
