import { STAT_PERIOD_MS } from "./nibp-constants.js";
import { withState } from "./nibp-effects.js";
import { beginMeasurement, runEvent } from "./nibp-measure.js";
import { isMeasuring } from "./nibp-model.js";
import { advanceSeries } from "./nibp-schedule.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput, NibpState } from "./nibp-model.js";

/**
 * The events of the NIBP that come by themselves (04, "NIBP transitions", "Timings"): the end of the
 * 5 min of STAT (NB16), the next event of the running measurement (NB06 to NB11, NB15), the next STAT
 * start (NB05) and the next automatic start (NB03). The order of the kinds is the order at the same
 * time: STAT ends before anything else starts, a measurement ends before an automatic start looks at
 * it.
 */
type NibpEventKind = "statEnd" | "run" | "statGap" | "seriesDue";

/** The next event and its session time. */
interface NibpEvent {
  readonly kind: NibpEventKind;
  readonly atMs: number;
}

/** The events that are due in a state, in the order of the kinds. */
function candidates(state: NibpState): readonly NibpEvent[] {
  const events: NibpEvent[] = [];
  const { stat, series } = state;
  if (stat !== undefined && !stat.ending) {
    events.push({ kind: "statEnd", atMs: stat.startedAt + STAT_PERIOD_MS });
  }
  if (state.phase !== "idle" && state.eventAt !== undefined) {
    events.push({ kind: "run", atMs: state.eventAt });
  }
  if (stat?.gapAt !== undefined) {
    events.push({ kind: "statGap", atMs: stat.gapAt });
  }
  if (series !== undefined && series.pausedAt === undefined) {
    events.push({ kind: "seriesDue", atMs: series.dueAt });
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
 * @returns A session time in milliseconds, or `undefined` when nothing is due.
 */
export function nibpDeadline(state: NibpState): number | undefined {
  return nextEventOf(state)?.atMs;
}

/**
 * The 5 min of STAT are over (NB16): no new STAT start; a running measurement completes and STAT
 * ends with it, otherwise STAT ends now and the previous mode applies again.
 */
function statEnded(step: NibpStep): NibpStep {
  const { stat } = step.state;
  if (stat === undefined) {
    return step;
  }
  return isMeasuring(step.state)
    ? withState(step, { stat: { ...stat, gapAt: undefined, ending: true } })
    : withState(step, { stat: undefined, pending: false });
}

/** The 4 s after an empty cuff are over (NB05): the next STAT measurement starts. */
function statGapDue(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const { stat, phase } = step.state;
  if (stat === undefined) {
    return step;
  }
  const cleared = withState(step, { stat: { ...stat, gapAt: undefined } });
  return phase === "idle" ? beginMeasurement(cleared, input, atMs) : cleared;
}

/**
 * The next automatic start is due (NB03, D3-NBP-012, D3-NBP-014): it starts a measurement when none
 * runs and STAT is off, is kept while the cuff empties, and is skipped while a measurement or STAT
 * runs; the series goes on on its schedule in every case.
 */
function seriesDue(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const { series, stat, phase } = step.state;
  if (series === undefined) {
    return step;
  }
  const next = withState(step, { series: advanceSeries(series, input.settings.interval) });
  if (stat !== undefined) {
    return next;
  }
  if (phase === "idle") {
    return beginMeasurement(next, input, atMs);
  }
  return phase === "venting" ? withState(next, { pending: true }) : next;
}

function handle(step: NibpStep, input: NibpInput, event: NibpEvent): NibpStep {
  switch (event.kind) {
    case "statEnd":
      return statEnded(step);
    case "run":
      return runEvent(step, input, event.atMs);
    case "statGap":
      return statGapDue(step, input, event.atMs);
    case "seriesDue":
      return seriesDue(step, input, event.atMs);
  }
}

/**
 * Brings the NIBP up to date: handles every event that is due up to `nowMs`, each at its own time,
 * so that the timeline of a measurement is exact whatever the time of the wake-up.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param nowMs - The session time.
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
