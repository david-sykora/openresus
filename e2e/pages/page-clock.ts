import type { Page } from "@playwright/test";

/** The time a paused page shows after the start: a baseline shows the session time of the join and does not tick. */
const PAUSE_AFTER_START_MS = 100;

/** How often the clock is installed again when the pause target was already behind it. */
const ATTEMPTS = 5;

/** Whether a failure is the one of a pause target that lies in the past. */
function isPastTarget(error: unknown): boolean {
  return error instanceof Error && error.message.includes("Cannot fast-forward to the past");
}

/**
 * Installs the fake clock of a page at `startMs` and pauses it at `startMs` plus 100 ms, before the page loads, so
 * that the time the page shows is the same in every run.
 *
 * The clock runs in real time between `install` and `pauseAt`. Under load (several suites at once)
 * more than 100 ms can pass there, and `pauseAt` then aims at the past. The clock is not installed
 * earlier, because the page's `performance.now()` (the clock of the app) would start later than the
 * baselines and the journeys expect; it is installed again, which starts it at `startMs` once more,
 * and the pause is tried again.
 *
 * @param page - The page whose clock is paused.
 * @param startMs - The time the page starts at, the shared `PAGE_START_MS`.
 * @throws Error when the pause target lay in the past in every attempt, or for any other failure.
 */
export async function pauseClockAtStart(page: Page, startMs: number): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    await page.clock.install({ time: startMs });
    try {
      await page.clock.pauseAt(startMs + PAUSE_AFTER_START_MS);
      return;
    } catch (error) {
      // Only the late pause is tried again, with a fresh install; any other failure, and the last one, is the caller's.
      if (!isPastTarget(error) || attempt >= ATTEMPTS) {
        throw error;
      }
    }
  }
}
