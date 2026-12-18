import type { TimelineItem } from "./timeline-types.js";

/** One pause of the run: from `startMs` to `endMs`, or `null` while it goes on. */
export interface PauseInterval {
  /** Session time of the `runPaused` entry. */
  readonly startMs: number;
  /** Session time of the `runResumed` entry or of the end of the run; `null` while the pause goes on. */
  readonly endMs: number | null;
}

function bySeq(left: TimelineItem, right: TimelineItem): number {
  return left.seq - right.seq;
}

/**
 * The pauses of a run (RP-03), read from the `runPaused` and `runResumed` items in `seq` order. A
 * `runPaused` opens a pause and the next `runResumed` closes it; a `runResumed` with no open pause
 * and a second `runPaused` in an open pause are ignored (the server refuses such commands, so a log
 * has none). A pause that is still open when the run ended ends with the run.
 *
 * @param items - The timeline, from `foldTimeline`; items of other types are ignored.
 * @param endedAtMs - Session time the run ended at, `null` while it has not ended.
 * @returns The pauses in the order they began.
 */
export function pauseIntervals(
  items: readonly TimelineItem[],
  endedAtMs: number | null,
): readonly PauseInterval[] {
  const pauses: PauseInterval[] = [];
  let openSince: number | null = null;
  for (const item of [...items].sort(bySeq)) {
    if (item.entry.type === "runPaused" && openSince === null) {
      openSince = item.timeMs;
    } else if (item.entry.type === "runResumed" && openSince !== null) {
      pauses.push({ startMs: openSince, endMs: item.timeMs });
      openSince = null;
    }
  }
  return openSince === null ? pauses : [...pauses, { startMs: openSince, endMs: endedAtMs }];
}

/**
 * The paused time inside a span of session time.
 *
 * @param pauses - The pauses of the run, see {@link pauseIntervals}; an open pause counts up to `toMs`.
 * @param fromMs - Start of the span.
 * @param toMs - End of the span.
 * @returns The milliseconds of the span that lie inside a pause; 0 for an empty span.
 */
export function pausedBetween(
  pauses: readonly PauseInterval[],
  fromMs: number,
  toMs: number,
): number {
  let total = 0;
  for (const pause of pauses) {
    const start = Math.max(pause.startMs, fromMs);
    const end = Math.min(pause.endMs ?? toMs, toMs);
    total += Math.max(0, end - start);
  }
  return total;
}
