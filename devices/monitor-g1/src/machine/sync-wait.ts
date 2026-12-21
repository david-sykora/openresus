import { ecgSourceAvailable } from "./availability.js";
import { SYNC_WINDOW_MS } from "./defibrillation-state.js";
import { pacingOverlayOf } from "./pacing-pulses.js";
import { beatsOf, qrsPeaksBetween } from "./qrs-sense.js";

import type { MachineContext } from "./context.js";

/** A QRS was detected: the synchronised shock is delivered at its R peak (G1-SYN-005). */
export interface SyncPeakFound {
  readonly kind: "peak";
  /** The clock time of the R peak, the `at` of the shock. */
  readonly atMs: number;
}

/** The window is over and no QRS was detected: the shock is not delivered (G1-SYN-006). */
export interface SyncWindowOver {
  readonly kind: "over";
}

/** No QRS yet and the window is open: the next scan starts at `untilMs`. */
export interface SyncStillWaiting {
  readonly kind: "waiting";
  readonly untilMs: number;
}

/** What a scan of a waiting synchronised shock finds (G1-SYN-005, G1-SYN-006). */
export type SyncScan = SyncPeakFound | SyncStillWaiting | SyncWindowOver;

/**
 * Looks for the QRS complex that a waiting synchronised shock is delivered at: the first R peak of
 * the ECG source in use at or after the press of `SHOCK` and within 2 s of it (G1-SYN-005,
 * G1-SYN-006). The period starts where the last scan ended and ends now, but not after the end of
 * the window, so a peak at 2000 ms is not within it. The detection counts the paced complexes of the
 * device's own capturing pulses as QRS complexes (G1-SYN-004). Without an available source (G1-SYN-003)
 * or a snapshot no QRS is detected.
 *
 * @param context - The context of the machine with a waiting shock.
 * @param nowMs - The clock time of the scan.
 * @returns The peak to deliver at, the end of the window, or the position the next scan starts at.
 */
export function syncScanOf(context: MachineContext, nowMs: number): SyncScan {
  const { wait } = context.defibrillation;
  if (wait === undefined) {
    return { kind: "over" };
  }
  const windowEndMs = wait.pressedAtMs + SYNC_WINDOW_MS;
  const untilMs = Math.min(nowMs, windowEndMs);
  const { snapshot } = context;
  const [first] =
    snapshot !== undefined && ecgSourceAvailable(snapshot, context.ecgSource)
      ? qrsPeaksBetween(
          beatsOf(snapshot.rhythm),
          wait.scannedUntilMs,
          untilMs,
          pacingOverlayOf(context.pacing),
        )
      : [];
  if (first !== undefined) {
    return { kind: "peak", atMs: first };
  }
  return nowMs >= windowEndMs ? { kind: "over" } : { kind: "waiting", untilMs };
}

/**
 * The time of a synchronised shock that is delivered now: the R peak the scan found, else now. It is
 * the `at` of the `defibrillate` action and the time the shock artefact starts (G1-SYN-005,
 * G1-ECG-011).
 *
 * @param context - The context of the machine with a waiting shock.
 * @returns The clock time of the shock.
 */
export function syncShockAtMs(context: MachineContext): number {
  const scan = syncScanOf(context, context.clock.now());
  return scan.kind === "peak" ? scan.atMs : context.clock.now();
}
