import { assertEvent } from "xstate";

import { base } from "./base-setup.js";
import {
  NIBP_CUFF_LOST_CONSUMES_ARMED,
  NIBP_CUFF_LOST_FAILURE,
  NIBP_END_CONSUMES_ARMED,
  NIBP_FAIL_NOW_CONSUMES_ARMED,
  cancelledNibp,
  failedNibp,
  measuredNibp,
  outcomeOf,
  startedNibp,
  steppedNibp,
} from "./nibp-state.js";
import { sessionTimeOf } from "./session-time.js";

/** The named actions of the NIBP region (05-nibp.md); the machine adds them to its setup. */
export const nibpActions = {
  /** G1-PLT-041: the armed failure of the next measurement; `null` clears it. */
  armNibpFailure: base.assign({
    nibp: ({ context, event }) => {
      assertEvent(event, "nibp.arm");
      return { ...context.nibp, armedFailure: event.kind ?? undefined };
    },
  }),
  /** G1-NBP-003: the phase becomes `inflating` with the cuff pressure 0. */
  startNibp: base.assign({ nibp: ({ context }) => startedNibp(context.nibp) }),
  /** G1-NBP-004, G1-NBP-005: one step of the cuff pressure. */
  stepNibp: base.assign({ nibp: ({ context }) => steppedNibp(context.nibp) ?? context.nibp }),
  /** G1-NBP-009: no result, no action, the armed failure stays. */
  cancelNibp: base.assign({ nibp: ({ context }) => cancelledNibp(context.nibp) }),
  /** G1-NBP-008, G1-NBP-012: `nibpMeasured` or `nibpFailed`, once, at the end of the deflation. */
  reportNibpEnd: base.createAction(({ context }) => {
    const outcome = outcomeOf(context.nibp, context.snapshot);
    const at = sessionTimeOf(context.clock);
    context.sendAction(
      outcome.kind === "measured"
        ? { type: "nibpMeasured", ...outcome.result, at }
        : { type: "nibpFailed", kind: outcome.failure, at },
    );
  }),
  /** G1-NBP-007, G1-NBP-012: the result is stored, or a failure clears it and the armed failure (G1-NBP-011 (b)). */
  endNibp: base.assign({
    nibp: ({ context }) => {
      const outcome = outcomeOf(context.nibp, context.snapshot);
      return outcome.kind === "measured"
        ? measuredNibp(context.nibp, outcome.result)
        : failedNibp(context.nibp, NIBP_END_CONSUMES_ARMED);
    },
  }),
  /** G1-NBP-011 (c): `nibpFailed` of the kind the instructor named. */
  reportNibpFailNow: base.createAction(({ context, event }) => {
    assertEvent(event, "nibp.failNow");
    context.sendAction({
      type: "nibpFailed",
      kind: event.kind,
      at: sessionTimeOf(context.clock),
    });
  }),
  /** G1-NBP-011 (c), OQ-2608: the measurement fails at once and the armed failure is cleared. */
  failNibpNow: base.assign({
    nibp: ({ context }) => failedNibp(context.nibp, NIBP_FAIL_NOW_CONSUMES_ARMED),
  }),
  /** G1-NBP-015: `nibpFailed` of the kind `airLeak`. */
  reportNibpCuffLost: base.createAction(({ context }) => {
    context.sendAction({
      type: "nibpFailed",
      kind: NIBP_CUFF_LOST_FAILURE,
      at: sessionTimeOf(context.clock),
    });
  }),
  /** G1-NBP-015, OQ-2609: the measurement fails and the armed failure is cleared, as the server clears it. */
  failNibpCuffLost: base.assign({
    nibp: ({ context }) => failedNibp(context.nibp, NIBP_CUFF_LOST_CONSUMES_ARMED),
  }),
};
