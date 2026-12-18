import type { EventLogEntry, ShockOutcome } from "@openresus/protocol";

/**
 * Brings an outcome to the form the session keeps: arming `unchanged` is the same as arming
 * nothing.
 *
 * @param outcome - The outcome of an accepted command, or `null`.
 * @returns The outcome that is kept; `null` for nothing and for `unchanged`.
 */
function keptOutcome(outcome: ShockOutcome | null): ShockOutcome | null {
  return outcome?.kind === "unchanged" ? null : outcome;
}

/**
 * Rebuilds the armed outcome from what the event log still knows: the newest
 * `setNextShockOutcome` entry counts only when no `shockOutcomeApplied` entry came after it. Only
 * accepted commands are logged, so the newest entry is the arming.
 *
 * @param armed - The newest `setNextShockOutcome` entry (see `latestEntryOfType`); any other entry or `undefined` means none.
 * @param applied - The newest `shockOutcomeApplied` entry; any other entry or `undefined` means none.
 * @returns The outcome the next shock applies; `null` when nothing is armed.
 */
export function rebuildNextShockOutcome(
  armed: EventLogEntry | undefined,
  applied: EventLogEntry | undefined,
): ShockOutcome | null {
  if (armed?.type !== "setNextShockOutcome") {
    return null;
  }
  if (applied?.type === "shockOutcomeApplied" && applied.seq > armed.seq) {
    return null;
  }
  return keptOutcome(armed.payload.outcome);
}

/** The outcome the next shock of one session applies, kept in memory (rebuilt from the event log with the run). */
export class SessionShockOutcome {
  private current: ShockOutcome | null;

  /**
   * @param initial - The outcome to start from; none when absent.
   */
  constructor(initial: ShockOutcome | null = null) {
    this.current = keptOutcome(initial);
  }

  /** @returns The armed outcome; `null` when nothing is armed. */
  next(): ShockOutcome | null {
    return this.current;
  }

  /**
   * Applies an accepted `setNextShockOutcome` command.
   *
   * @param outcome - The outcome to arm, or `null` to disarm; `unchanged` disarms too.
   */
  arm(outcome: ShockOutcome | null): void {
    this.current = keptOutcome(outcome);
  }

  /**
   * Takes the armed outcome for a shock: it is disarmed at once, so it applies to one shock only.
   *
   * @returns The outcome that was armed; `null` when nothing was.
   */
  take(): ShockOutcome | null {
    const taken = this.current;
    this.current = null;
    return taken;
  }
}
