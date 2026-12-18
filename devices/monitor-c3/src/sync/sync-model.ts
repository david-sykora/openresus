/** The sync mode of manual mode (08-sync, region `sync`): the menu rows `Async.`, `Sync.` and `Auto Sync.`. */
export type SyncMode = "async" | "sync" | "autoSync";

/** The modes in the order of the menu rows, top to bottom: `Async.`, `Sync.`, `Auto Sync.` (C3-SYN-001). */
export const SYNC_MODES: readonly SyncMode[] = ["async", "sync", "autoSync"];

/** The mode of every mission until the user chooses another (SY21, C3-SYN-015, OQ-712). */
export const INITIAL_SYNC_MODE: SyncMode = "autoSync";

/** A QRS counts as detected while it is less than 2 s old (C3-SYN-006, OQ-708). */
export const QRS_DETECTED_MS = 2000;

/** Everything the region `sync` remembers for a mission (13-statechart, region `sync`). */
export interface SyncState {
  /** The stored mode; it survives shocks, mode changes and re-entries of manual mode until switch-off (C3-SYN-013, C3-SYN-015, SY22). */
  readonly mode: SyncMode;
  /** The clock time at which the latest QRS on a valid channel 1 ECG arrived; `undefined` before the first one (SY18). */
  readonly lastQrsAtMs: number | undefined;
}

/**
 * The sync part of a switch-on: `Auto Sync` and no QRS seen yet (SY21).
 *
 * @returns The fresh state.
 */
export function freshSync(): SyncState {
  return { mode: INITIAL_SYNC_MODE, lastQrsAtMs: undefined };
}

/**
 * Whether QRS complexes are detected: the channel 1 ECG is valid and the latest QRS is less than
 * 2 s old (C3-SYN-006, OQ-708).
 *
 * @param state - The sync state.
 * @param ecgValid - The channel 1 ECG is valid.
 * @param nowMs - The clock time.
 * @returns `true` when the next shock could be released on a QRS.
 */
export function isQrsDetected(state: SyncState, ecgValid: boolean, nowMs: number): boolean {
  return ecgValid && state.lastQrsAtMs !== undefined && nowMs - state.lastQrsAtMs < QRS_DETECTED_MS;
}

/** Which box of the indicator is filled, or none (C3-SYN-006). */
export type SyncBox = "async" | "sync" | "none";

/**
 * The filled box of the sync indicator (C3-SYN-006, OQ-708): `SYNC` while QRS complexes are
 * detected in Sync and Auto Sync mode; `ASYNC` in Async mode and in Auto Sync mode with a valid
 * ECG; none without a valid ECG and in Sync mode without detected QRS complexes.
 *
 * @param state - The sync state.
 * @param ecgValid - The channel 1 ECG is valid.
 * @param nowMs - The clock time.
 * @returns The filled box.
 */
export function filledBoxOf(state: SyncState, ecgValid: boolean, nowMs: number): SyncBox {
  if (!ecgValid) {
    return "none";
  }
  if (state.mode !== "async" && isQrsDetected(state, ecgValid, nowMs)) {
    return "sync";
  }
  return state.mode === "sync" ? "none" : "async";
}
