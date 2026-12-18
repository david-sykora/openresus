import { STAT_PERIOD_MS } from "./nibp-constants.js";
import { withState } from "./nibp-effects.js";
import { beginMeasurement, runEvent } from "./nibp-measure.js";
import { cycleGridOf, settleAuto } from "./nibp-schedule.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput, NibpState } from "./nibp-model.js";

/**
 * The events of the NIBP that come by themselves (04, "NIBP transitions", "Timings"): the end of the
 * 5 min of STAT, the next event of the running measurement, the next STAT start and the next
 * automatic start. The order of the kinds is the order at the same time: STAT ends before anything
 * else starts (B8-NBP-050, B8-NBP-051), a measurement ends before an automatic start settles against
 * it (B8-NBP-042).
 */
type NibpEventKind = "statEnd" | "run" | "statGap" | "autoDue";

/** The next event and its clock time. */
interface NibpEvent {
  readonly kind: NibpEventKind;
  readonly atMs: number;
}

/** The events that are due in a state, in the order of the kinds. */
function candidates(state: NibpState): readonly NibpEvent[] {
  const events: NibpEvent[] = [];
  if (state.stat !== undefined) {
    events.push({ kind: "statEnd", atMs: state.stat.startedAt + STAT_PERIOD_MS });
  }
  if (state.phase !== "idle" && state.eventAt !== undefined) {
    events.push({ kind: "run", atMs: state.eventAt });
  }
  if (state.stat?.gapAt !== undefined) {
    events.push({ kind: "statGap", atMs: state.stat.gapAt });
  }
  const free = state.phase === "idle" && state.stat === undefined && state.pending === undefined;
  if (state.auto !== undefined && free) {
    events.push({ kind: "autoDue", atMs: state.auto.dueAt });
  }
  return events;
}

/** The earliest event; at the same time the first of the kinds wins. */
function nextEventOf(state: NibpState): NibpEvent | undefined {
  return candidates(state).reduce<NibpEvent | undefined>(
    (best, event) => (best === undefined || event.atMs < best.atMs ? event : best),
    undefined,
  );
}

/**
 * The next time the NIBP changes by itself.
 *
 * @param state - The NIBP state.
 * @returns A clock time in milliseconds, or `undefined` when nothing is due.
 */
export function nibpDeadline(state: NibpState): number | undefined {
  return nextEventOf(state)?.atMs;
}

/** The 5 min of STAT are over: no new STAT start; a running measurement completes, then NIBP Auto resumes (B8-NBP-051). */
function statEnded(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const { auto, phase, pending, endedAt } = step.state;
  const settled =
    auto !== undefined && phase === "idle"
      ? settleAuto(auto, endedAt, atMs, cycleGridOf(input))
      : auto;
  return withState(step, {
    stat: undefined,
    pending: pending === "stat" ? undefined : pending,
    auto: settled,
  });
}

/** The 4 s after a result or a failure are over: the next STAT measurement starts, or is kept while the cuff empties (B8-NBP-050). */
function statGapDue(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const { stat, phase } = step.state;
  if (stat === undefined) {
    return step;
  }
  if (phase === "idle") {
    return beginMeasurement(step, input, "stat", atMs);
  }
  const cleared = { ...stat, gapAt: undefined };
  return withState(
    step,
    phase === "venting" ? { stat: cleared, pending: "stat" } : { stat: cleared },
  );
}

function handle(step: NibpStep, input: NibpInput, event: NibpEvent): NibpStep {
  switch (event.kind) {
    case "statEnd":
      return statEnded(step, input, event.atMs);
    case "run":
      return runEvent(step, input, event.atMs);
    case "statGap":
      return statGapDue(step, input, event.atMs);
    case "autoDue":
      return beginMeasurement(step, input, "auto", event.atMs);
  }
}

/**
 * Brings the NIBP up to date: handles every event that is due up to `nowMs`, each at its own time,
 * so that the timeline of a measurement is exact whatever the time of the wake-up.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings and the patient.
 * @param nowMs - The clock time.
 * @returns The step with the effects of the events appended.
 */
export function advanceNibp(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  let current = step;
  let event = nextEventOf(current.state);
  while (event !== undefined && event.atMs <= nowMs) {
    current = handle(current, input, event);
    event = nextEventOf(current.state);
  }
  return current;
}
