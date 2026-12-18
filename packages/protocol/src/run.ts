import { z } from "zod";

import { SessionTimeMsSchema } from "./identifiers.js";

/**
 * Phase of the training run of a session: `preparation` (the default, the
 * devices can already join), `running` (the instructor started the run) and
 * `ended` (the instructor ended the run; the session itself may go on).
 */
export const RunPhaseSchema = z.enum(["preparation", "running", "ended"]);

/**
 * The run of a session as `session:state` carries it. The times are session
 * times, `null` until the phase reaches them: `startedAtMs` from `running`,
 * `endedAtMs` in `ended`, `cycleStartedAtMs` from `running` (the start of the
 * current 2-minute cycle, which `startRun` and `restartCycle` set).
 *
 * A run can be paused (RP-01). The run time of a running run is
 * `now - startedAtMs - pausedTotalMs`; while `paused`, it stands at
 * `pauseStartedAtMs - startedAtMs - pausedTotalMs`. A resume moves `cycleStartedAtMs` forward by the
 * length of the pause, so the cycle clock does not advance while paused either. The server always
 * sends the three pause fields; a payload without them means a run that was never paused.
 */
export const RunStateSchema = z
  .strictObject({
    /** Where the run is. */
    phase: RunPhaseSchema,
    /** Session time of `startRun`, `null` before it. */
    startedAtMs: SessionTimeMsSchema.nullable(),
    /** Session time of `endRun`, `null` before it. */
    endedAtMs: SessionTimeMsSchema.nullable(),
    /** Session time the current 2-minute cycle began (`startRun` or the last `restartCycle`), `null` before the run started. */
    cycleStartedAtMs: SessionTimeMsSchema.nullable(),
    /** `true` while the whole simulation stands still (`pauseRun`); only in the phase `running`. */
    paused: z.boolean().default(false),
    /** The length of the pauses that are over, in milliseconds (the paused time since `startedAtMs`); 0 before any. */
    pausedTotalMs: z.int().nonnegative().default(0),
    /** Session time the current pause began, `null` while the run is not paused. */
    pauseStartedAtMs: SessionTimeMsSchema.nullable().default(null),
  })
  .refine((run) => run.paused === (run.pauseStartedAtMs !== null), {
    message: "pauseStartedAtMs is set exactly while the run is paused",
  });

/** Phase of a run. */
export type RunPhase = z.infer<typeof RunPhaseSchema>;

/** State of a run. */
export type RunState = z.infer<typeof RunStateSchema>;
