import { CLOCK_MS, SECOND_MS } from "./cuff.js";
import { change, emit } from "./nibp-draft.js";
import { startNibpTimer, stopNibpTimer } from "./nibp-effects.js";
import { NIBP_INTERVALS } from "./nibp-model.js";

import type { Draft } from "./nibp-draft.js";

const SECONDS_PER_MINUTE = 60;
const MS_PER_S = 1000;

/** The countdown to the next automatic measurement and the time until it steps to the next second. */
interface Countdown {
  /** The whole seconds shown, counted up: 263.3 s left shows 264, and 0 only at the start. */
  readonly seconds: number;
  /** The time until the countdown shows one second less, so that it reaches 0 at the start time. */
  readonly stepMs: number;
}

/**
 * The countdown to the next automatic measurement: the interval minus the time since the last
 * automatic start, start to start, not below 00:00 (C3-NBP-014, OQ-618). The seconds are counted
 * up and step at the whole seconds before the start time, so the measurement starts exactly one
 * interval after the last start (OQ-766).
 *
 * @param draft - The draft.
 * @param nowMs - The clock time.
 * @returns The seconds to show and the time to the next step.
 */
export function countdownAt(draft: Draft, nowMs: number): Countdown {
  const { intervalMin, lastAutoStartAt } = draft.state;
  const leftMs = intervalMin * SECONDS_PER_MINUTE * MS_PER_S - (nowMs - lastAutoStartAt);
  if (leftMs <= 0) {
    return { seconds: 0, stepMs: SECOND_MS };
  }
  const seconds = Math.ceil(leftMs / MS_PER_S);
  return { seconds, stepMs: leftMs - (seconds - 1) * MS_PER_S };
}

/** The timer effect that goes with a countdown: it steps while there is time left. */
function secondTimerFor(countdown: Countdown): ReturnType<typeof startNibpTimer> {
  return countdown.seconds > 0
    ? startNibpTimer("nibpSecond", countdown.stepMs)
    : stopNibpTimer("nibpSecond");
}

/**
 * `Auto` selects the interval mode (NB19): the softkey is inverted, the countdown shows `--:--`
 * and the clock symbol alternates with the alarm-off symbol of the field.
 *
 * @param draft - The draft.
 * @returns The draft with the interval mode armed.
 */
export function selectAuto(draft: Draft): Draft {
  return emit(
    change(draft, { interval: "armed", countdownSec: undefined, clockShown: true }),
    startNibpTimer("nibpClock", CLOCK_MS),
  );
}

/**
 * `Auto` pressed again leaves the interval mode (NB25): interval, countdown and clock go; a
 * running measurement continues.
 *
 * @param draft - The draft.
 * @returns The draft without the interval mode.
 */
export function leaveAuto(draft: Draft): Draft {
  return emit(
    change(draft, { interval: "off", countdownSec: undefined, clockShown: true }),
    stopNibpTimer("nibpSecond"),
    stopNibpTimer("nibpClock"),
  );
}

/**
 * `Stop` ends the measurement of the interval: `--:--` and no automatic start until `Start`
 * (NB27, C3-NBP-012).
 *
 * @param draft - The draft.
 * @returns The draft, with the interval armed again when it was running or counting.
 */
export function stopInterval(draft: Draft): Draft {
  const { interval } = draft.state;
  if (interval !== "running" && interval !== "counting") {
    return draft;
  }
  return emit(
    change(draft, { interval: "armed", countdownSec: undefined }),
    stopNibpTimer("nibpSecond"),
  );
}

/**
 * An automatic measurement starts (NB20, NB23): the schedule is measured from this start.
 *
 * @param draft - The draft.
 * @param nowMs - The clock time.
 * @returns The draft with the interval running.
 */
export function beginRunning(draft: Draft, nowMs: number): Draft {
  return emit(
    change(draft, { interval: "running", lastAutoStartAt: nowMs, countdownSec: undefined }),
    stopNibpTimer("nibpSecond"),
  );
}

/**
 * A measurement of the interval ended (NB21): the countdown to the next automatic measurement
 * starts, measured from the start of the last one.
 *
 * @param draft - The draft.
 * @param nowMs - The clock time.
 * @returns The draft, counting when the interval was running.
 */
export function measurementEnded(draft: Draft, nowMs: number): Draft {
  if (draft.state.interval !== "running") {
    return draft;
  }
  const countdown = countdownAt(draft, nowMs);
  return emit(
    change(draft, { interval: "counting", countdownSec: countdown.seconds }),
    secondTimerFor(countdown),
  );
}

/**
 * `Interv.` steps to the next interval, `60:00` to `01:00`; a running countdown is calculated
 * again, start to start (NB26, OQ-618).
 *
 * @param draft - The draft.
 * @param nowMs - The clock time.
 * @returns The draft with the new interval.
 */
export function stepInterval(draft: Draft, nowMs: number): Draft {
  const index = NIBP_INTERVALS.indexOf(draft.state.intervalMin);
  const next = NIBP_INTERVALS.at((index + 1) % NIBP_INTERVALS.length) ?? draft.state.intervalMin;
  const stepped = change(draft, { intervalMin: next });
  if (stepped.state.interval !== "counting") {
    return stepped;
  }
  const countdown = countdownAt(stepped, nowMs);
  return emit(change(stepped, { countdownSec: countdown.seconds }), secondTimerFor(countdown));
}

/**
 * One second of the countdown has passed (NB22): it decrements and stays at 00:00 until the next
 * automatic measurement can start (NB24).
 *
 * @param draft - The draft.
 * @returns The draft.
 */
export function onSecond(draft: Draft): Draft {
  const { interval, countdownSec } = draft.state;
  if (interval !== "counting" || countdownSec === undefined || countdownSec <= 0) {
    return draft;
  }
  const next = countdownSec - 1;
  return emit(
    change(draft, { countdownSec: next }),
    secondTimerFor({ seconds: next, stepMs: SECOND_MS }),
  );
}

/**
 * The clock symbol and the alarm-off symbol of the field swap while the interval mode is selected
 * (C3-NBP-016, OQ-619).
 *
 * @param draft - The draft.
 * @returns The draft with the other symbol.
 */
export function onClock(draft: Draft): Draft {
  if (draft.state.interval === "off") {
    return draft;
  }
  return emit(
    change(draft, { clockShown: !draft.state.clockShown }),
    startNibpTimer("nibpClock", CLOCK_MS),
  );
}
