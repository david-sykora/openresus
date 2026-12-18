import type { PatientCommand } from "@openresus/physiology";
import { RhythmIdSchema } from "@openresus/protocol";
import type { ShockOutcome } from "@openresus/protocol";

import type { PendingShockOutcome } from "../realtime/session-runtime.js";

/**
 * The command that shows the isoelectric pause: asystole with the vitals kept, at the session time
 * of the shock. The runtime applies it itself; it is not logged and not an instructor
 * command, so it does not drop the outcome that waits.
 */
export const ASYSTOLE_COMMAND: PatientCommand = {
  type: "setRhythm",
  rhythmId: RhythmIdSchema.parse("asystole"),
  keepVitals: true,
};

/**
 * The patient command that applies an outcome: a `preset` applies the preset at once, a
 * `rhythm` sets the rhythm with the vitals kept.
 *
 * @param outcome - The outcome of a shock.
 * @returns The command; `undefined` for `unchanged`, which changes nothing.
 */
export function shockOutcomeCommand(outcome: ShockOutcome): PatientCommand | undefined {
  switch (outcome.kind) {
    case "unchanged":
      return undefined;
    case "preset":
      return { type: "applyPreset", presetId: outcome.presetId, transitionMs: 0 };
    case "rhythm":
      return {
        type: "setRhythm",
        rhythmId: outcome.rhythmId,
        ...(outcome.rateBpm === undefined ? {} : { rateBpm: outcome.rateBpm }),
        keepVitals: true,
      };
  }
}

/**
 * The outcome of a shock that waits for the end of the isoelectric pause. At most one
 * waits at a time. The runtime asks for it at the start of every tick.
 */
export class PostShockPause {
  private pending: PendingShockOutcome | undefined;

  /**
   * @param restored - The outcome the event log held when the session restarted; dropped when its
   *   due time is not after `nowMs`.
   * @param nowMs - Session time the runtime starts at.
   */
  constructor(restored: PendingShockOutcome | undefined, nowMs: number) {
    this.pending = restored !== undefined && restored.dueAtMs > nowMs ? restored : undefined;
  }

  /**
   * Lets an outcome wait; it replaces one that waited before.
   *
   * @param pending - The outcome and the session time at which it is applied.
   */
  schedule(pending: PendingShockOutcome): void {
    this.pending = pending;
  }

  /** Drops the waiting outcome; does nothing when none waits. */
  cancel(): void {
    this.pending = undefined;
  }

  /**
   * Takes the waiting outcome when it is due.
   *
   * @param nowMs - The session time of the tick.
   * @returns The outcome to apply now; `undefined` when none waits or its time has not come. It
   *   waits no longer afterwards.
   */
  takeDue(nowMs: number): ShockOutcome | undefined {
    if (this.pending === undefined || nowMs < this.pending.dueAtMs) {
      return undefined;
    }
    const { outcome } = this.pending;
    this.pending = undefined;
    return outcome;
  }
}
