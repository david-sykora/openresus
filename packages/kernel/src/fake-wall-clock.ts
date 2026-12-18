import { KernelError } from "./kernel-error.js";

import type { FakeClock } from "./clock.js";
import type { WallClock } from "./wall-clock.js";

/** Largest absolute epoch time (in ms) a `Date` can represent. */
const MAX_DATE_MS = 8.64e15;

/**
 * Creates a {@link WallClock} for tests that follows a {@link FakeClock}: the
 * wall clock time is `startEpochMs` plus the time the fake clock has advanced
 * since this call. Anchoring is fine here because a fake clock never drifts.
 *
 * @param clock - The fake clock that moves time forward.
 * @param startEpochMs - Wall clock time now, in milliseconds since the Unix epoch.
 * @returns A wall clock that moves only when `clock` does.
 * @throws {KernelError} `INVALID_TIME` when `startEpochMs` is not a finite
 *   number of milliseconds a date can hold (absolute value at most 8.64e15).
 */
export function createFakeWallClock(clock: FakeClock, startEpochMs: number): WallClock {
  if (!Number.isFinite(startEpochMs) || Math.abs(startEpochMs) > MAX_DATE_MS) {
    throw new KernelError(
      "INVALID_TIME",
      `Wall clock start must be a finite epoch time within the range of a date, got ${String(startEpochMs)}`,
    );
  }
  const anchorMs = clock.now();
  const nowEpochMs = (): number => startEpochMs + (clock.now() - anchorMs);
  return {
    nowEpochMs,
    nowIso: (): string => new Date(nowEpochMs()).toISOString(),
  };
}
