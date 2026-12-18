import { adjustedCprEndMs } from "../aed-guards.js";
import { cprTimeS } from "../aed-options.js";
import { base } from "../base-setup.js";
import { CPR_SECOND_MS } from "../constants.js";
import { withTherapy } from "../therapy-assign.js";

import type { CprReason } from "../therapy-context.js";

/** The ID of the delayed `timer.cprSecond`, so that it can be cancelled. */
const CPR_SECOND_ID = "cprSecond";

/** TH043, TH044: the CPR interval runs for a reason; it decides the CPR time of the setup. */
const cprBecause = (cprReason: CprReason): ReturnType<typeof base.assign> =>
  base.assign(({ context }) => withTherapy(context, { cprReason }));

/** Actions of the CPR intervals of the AED mode (06-aed, A23 to A28, L15-AED-020 to L15-AED-023, L15-AED-026). */
export const aedCprActions = {
  /** TH043: the interval after a shock; its time is CPR time 1. */
  cprAfterShock: cprBecause("afterShock"),

  /** TH044: the interval after no shock; its time is CPR time 2. */
  cprAfterNoShock: cprBecause("afterNoShock"),

  /** Entry of `aed.cprStart`: `Start CPR` with its voice, and the metronome starts at the same time (L15-AED-020, L15-CPR-006, ME08). */
  beginCprInterval: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withTherapy(context, { panelSinceMs: context.clock.now() }));
    enqueue.emit({ type: "playVoice", id: "voice-start-cpr" });
    enqueue.raise({ type: "metronome.start" });
  }),

  /** Entry of `aed.cprCountdown` (TH045): the countdown starts at the CPR time of the setup, or the initial or pre-shock time; the initial one says the voice of its prompt (OQ-129, OQ-182, L15-AED-050). */
  beginCprCountdown: base.enqueueActions(({ context, enqueue }) => {
    const endMs = context.clock.now() + cprTimeS(context) * 1000;
    enqueue.assign(withTherapy(context, { cprNominalEndMs: endMs, cprEndAtMs: endMs }));
    enqueue.raise({ type: "timer.cprSecond" }, { id: CPR_SECOND_ID, delay: CPR_SECOND_MS });
    if (context.therapy.cprReason === "initial" && !context.therapy.noShockAfterCpr) {
      enqueue.emit({ type: "playVoice", id: "voice-witnessed-arrest" });
    }
  }),

  /**
   * TH047: a second is over; the end of the interval is rounded to the end of a compression cycle
   * and the next tick comes after a second or when the interval ends (L15-AED-023).
   */
  tickCprCountdown: base.enqueueActions(({ context, enqueue }) => {
    const now = context.clock.now();
    const endMs = adjustedCprEndMs(context) ?? now;
    enqueue.assign(withTherapy(context, { cprEndAtMs: endMs }));
    enqueue.raise(
      { type: "timer.cprSecond" },
      { id: CPR_SECOND_ID, delay: Math.max(1, Math.min(CPR_SECOND_MS, endMs - now)) },
    );
  }),

  /** Exit of `aed.cprCountdown`: the timer stops and the interval is forgotten. */
  endCprCountdown: base.enqueueActions(({ context, enqueue }) => {
    enqueue.cancel(CPR_SECOND_ID);
    enqueue.assign(
      withTherapy(context, {
        cprReason: undefined,
        cprNominalEndMs: undefined,
        cprEndAtMs: undefined,
      }),
    );
  }),

  /** TH046: CPR silences the metronome of the interval, and a second press resumes it (L15-AED-026). */
  toggleMetronomeSilence: base.raise({ type: "metronome.silenceToggle" }),

  /** TH048, TH049, TH050: the interval is over or cut short, and the metronome stops (L15-AED-022). */
  stopIntervalMetronome: base.raise({ type: "metronome.stop" }),
};
