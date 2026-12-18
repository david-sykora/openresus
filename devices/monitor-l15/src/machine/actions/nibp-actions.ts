import { assertEvent } from "xstate";

import { base } from "../base-setup.js";
import {
  DEFAULT_MESSAGE_MS,
  MILLISECONDS_PER_MINUTE,
  NIBP_MEASURE_MAX_MS,
  NIBP_MEASURE_MIN_MS,
} from "../constants.js";
import { initialNibp } from "../nibp-context.js";
import {
  failedEffect,
  failureMessageOf,
  measuredEffect,
  measuredLogEffect,
} from "../nibp-effects.js";
import { deflationEndOf, readingOf, targetPressureOf } from "../nibp-measure.js";

import type { MachineContext } from "../context.js";
import type { MeasureKind, NibpContext, NibpMeasure } from "../nibp-context.js";

/** The nibp part of the context with changes. */
function withNibp(context: MachineContext, change: Partial<NibpContext>): Partial<MachineContext> {
  return { nibp: { ...context.nibp, ...change } };
}

/** The measurement a start begins: duration from the seeded `Rng`, target and end of the cuff curve. */
function measureAtStart(context: MachineContext, kind: MeasureKind): NibpMeasure {
  const { nibp } = context;
  return {
    kind,
    startedAtMs: context.clock.now(),
    durationMs: nibp.rng.int(NIBP_MEASURE_MIN_MS, NIBP_MEASURE_MAX_MS),
    targetMmHg: targetPressureOf(nibp),
    endMmHg: deflationEndOf(context.patient),
  };
}

/** Actions of the nibp region (13-statechart, NB01 to NB16). */
export const nibpActions = {
  /** Entry and exit of the region: a fresh module from the setup profile; the armed failure is kept (L15-NBP-006). */
  resetNibp: base.assign(({ context }) => ({
    nibp: initialNibp(context.setup, context.nibp.rng, context.nibp.nextFailure),
  })),

  /** NB15, L15-NBP-006: arms the failure of the next completed measurement; `null` clears it. */
  storeNibpFailure: base.assign(({ context, event }) => {
    assertEvent(event, "server.nibpFailNext");
    return withNibp(context, { nextFailure: event.kind ?? undefined });
  }),

  /** NB13, L15-NBP-003: the first inflation target. */
  setNibpInitialPressure: base.assign(({ context, event }) => {
    assertEvent(event, "ui.nibpInitialPressure");
    return withNibp(context, { initialPressureMmHg: event.mmHg });
  }),

  /** NB02: `NIBP Initializing` for 3 s (L15-NBP-001). */
  showNibpInitializing: base.raise({
    type: "msg.add",
    key: "nibpInitializing",
    durationMs: DEFAULT_MESSAGE_MS,
  }),

  /** NB03, NB06: `NIBP Check Cuff` for 3 s (L15-NBP-002). */
  showNibpCheckCuff: base.raise({
    type: "msg.add",
    key: "nibpCheckCuff",
    durationMs: DEFAULT_MESSAGE_MS,
  }),

  /** NB04: the key or the menu starts a measurement; the interval starts again at the start. */
  startNibpManual: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withNibp(context, { measure: measureAtStart(context, "manual") }));
    enqueue.raise({ type: "nibp.restart" });
  }),

  /** NB05: the interval starts a measurement; it starts again at its end. */
  startNibpAuto: base.assign(({ context }) =>
    withNibp(context, { measure: measureAtStart(context, "auto") }),
  ),

  /** NB07: the result is the snapshot at the end; it is displayed, reported and logged (L15-NBP-008). */
  finishNibpResult: base.enqueueActions(({ context, enqueue }) => {
    const reading = readingOf(context.patient);
    if (reading.kind === "none") {
      return; // Guarded by `nibpReadingNull`: a missing value takes NB16.
    }
    const { result } = reading;
    enqueue.assign(
      withNibp(context, { measure: undefined, lastResult: result, lastSystolic: result.systolic }),
    );
    enqueue.emit(measuredEffect(context, result));
    enqueue.emit(measuredLogEffect(context));
    if (context.nibp.measure?.kind === "auto") {
      enqueue.raise({ type: "nibp.restart" });
    }
  }),

  /** NB16, OQ-332: a `null` pressure gives dashes, no message and no report. */
  finishNibpWithoutValue: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withNibp(context, { measure: undefined, lastResult: undefined }));
    if (context.nibp.measure?.kind === "auto") {
      enqueue.raise({ type: "nibp.restart" });
    }
  }),

  /**
   * NB08: the measurement fails with the armed kind or the kind of "fail now": dashes, the message
   * for 3 s and `nibpFailed`; the armed failure is used up either way.
   */
  failNibp: base.enqueueActions(({ context, event, enqueue }) => {
    const kind = event.type === "server.nibpFailNow" ? event.kind : context.nibp.nextFailure;
    if (kind === undefined) {
      return; // Guarded by `nibpFailureArmed`.
    }
    enqueue.assign(
      withNibp(context, { measure: undefined, lastResult: undefined, nextFailure: undefined }),
    );
    enqueue.raise({ type: "msg.add", key: failureMessageOf(kind), durationMs: DEFAULT_MESSAGE_MS });
    enqueue.emit(failedEffect(context, kind));
    if (context.nibp.measure?.kind === "auto") {
      enqueue.raise({ type: "nibp.restart" });
    }
  }),

  /** NB09, L15-NBP-004: NIBP cancels: no value, the armed failure stays, the previous result stays. */
  cancelNibp: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withNibp(context, { measure: undefined }));
    if (context.nibp.measure?.kind === "auto") {
      enqueue.raise({
        type: "msg.add",
        key: "autoNibpCancelled",
        durationMs: DEFAULT_MESSAGE_MS,
      });
      enqueue.raise({ type: "nibp.restart" });
    }
  }),

  /** NB14, OQ-187: the cuff came off: no value and no message; the previous result stays. */
  endNibpCuffOff: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign(withNibp(context, { measure: undefined }));
    if (context.nibp.measure?.kind === "auto") {
      enqueue.raise({ type: "nibp.restart" });
    }
  }),

  /** NB10, NB11: the interval of the menu; `off` stops the countdown. */
  storeNibpInterval: base.assign(({ context, event }) => {
    assertEvent(event, "ui.nibpInterval");
    return withNibp(context, {
      interval: event.minutes,
      ...(event.minutes === "off" ? { dueAtMs: undefined } : {}),
    });
  }),

  /** NB10, NB04 to NB06: the countdown starts from the interval now. */
  restartNibpInterval: base.assign(({ context }) => {
    const { interval } = context.nibp;
    return withNibp(context, {
      dueAtMs:
        interval === "off" ? undefined : context.clock.now() + interval * MILLISECONDS_PER_MINUTE,
    });
  }),
};
