import { STAT_PERIOD_MS } from "./nibp-constants.js";
import { pressureAt } from "./nibp-cuff.js";

import type { LocalTimeOf } from "../local-time.js";
import type { NibpMessageKey, NibpStartMode, NibpState } from "./nibp-model.js";

/** The progress bar of NIBP Auto or STAT (B8-NBP-007, B8-NBP-008). */
export interface NibpBar {
  readonly kind: "auto" | "stat";
  /** The filled fraction of the bar, 0 to 1. */
  readonly fill: number;
}

/** The displayed values of a result in whole mmHg (B8-NBP-027). */
export interface NibpShown {
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
}

/** What the NIBP window shows of the measurement at a time (B8-NBP-002 to B8-NBP-009). */
export interface NibpView {
  /** The values; `undefined` shows `---/---` and `(---)` (B8-NBP-004). */
  readonly shown: NibpShown | undefined;
  /** The start mode of the text at the bottom right (B8-NBP-005). */
  readonly mode: NibpStartMode;
  /** The clock time of the shown result; `undefined` for the mode alone. */
  readonly resultAtMs: number | undefined;
  /** The live cuff pressure while a measurement or its venting goes on (B8-NBP-006); `undefined` when the cuff is empty. */
  readonly cuffMmHg: number | undefined;
  /** STAT runs: `STAT` stands left of the cuff field (B8-NBP-008). */
  readonly stat: boolean;
  /** The bar of NIBP Auto, or of STAT while it runs; the mode text is not shown then (B8-NBP-007). */
  readonly bar: NibpBar | undefined;
  /** The filled fraction of the bar of NIBP Auto, also while STAT runs: the bar inside the menu button `Stop Cycling` (B8-NBP-012); `undefined` while NIBP Auto is off. */
  readonly autoFill: number | undefined;
  readonly message: NibpMessageKey | undefined;
}

/** The view of a monitor that has not measured and is not cycling (B8-NBP-004, B8-NBP-005). */
export const NO_NIBP_VIEW: NibpView = {
  shown: undefined,
  mode: "manual",
  resultAtMs: undefined,
  cuffMmHg: undefined,
  stat: false,
  bar: undefined,
  autoFill: undefined,
  message: undefined,
};

/** The view as the NIBP window shows it: the time of the result is the local time of day (B8-NBP-005). */
export interface NibpWindowView extends NibpView {
  /** The local time of the shown result in milliseconds; `undefined` for the mode alone. */
  readonly resultLocalMs: number | undefined;
}

/** The window of a monitor that has not measured and is not cycling (B8-NBP-004, B8-NBP-005). */
export const NO_NIBP_WINDOW_VIEW: NibpWindowView = { ...NO_NIBP_VIEW, resultLocalMs: undefined };

/**
 * Adds the local time of the shown result for the NIBP window (B8-NBP-005).
 *
 * @param view - What the NIBP shows.
 * @param localTime - The local time of a time of the session clock.
 * @returns The view of the window.
 */
export function windowViewOf(view: NibpView, localTime: LocalTimeOf): NibpWindowView {
  const { resultAtMs } = view;
  return { ...view, resultLocalMs: resultAtMs === undefined ? undefined : localTime(resultAtMs) };
}

function fraction(value: number): number {
  return Math.min(Math.max(value, 0), 1);
}

/** The elapsed fraction of the current cycle, from the last automatic start to the next scheduled one (B8-NBP-007, OQ-1185). */
function autoFillOf(state: NibpState, nowMs: number): number | undefined {
  const { auto } = state;
  if (auto === undefined) {
    return undefined;
  }
  const span = auto.dueAt - auto.lastStartAt;
  return span <= 0 ? 1 : fraction((nowMs - auto.lastStartAt) / span);
}

/** The remaining fraction of the 5 min of STAT (B8-NBP-008, OQ-1185). */
function statFillOf(state: NibpState, nowMs: number): number | undefined {
  const { stat } = state;
  return stat === undefined
    ? undefined
    : fraction((stat.startedAt + STAT_PERIOD_MS - nowMs) / STAT_PERIOD_MS);
}

function barOf(state: NibpState, nowMs: number): NibpBar | undefined {
  const stat = statFillOf(state, nowMs);
  const auto = autoFillOf(state, nowMs);
  if (stat !== undefined) {
    return { kind: "stat", fill: stat };
  }
  return auto === undefined ? undefined : { kind: "auto", fill: auto };
}

/**
 * The NIBP window as a function of the state and the time: values (or dashes), the mode text, the
 * live cuff pressure, the bar and the message (B8-NBP-002 to B8-NBP-009).
 *
 * @param state - The NIBP state.
 * @param nowMs - The clock time.
 * @returns The view.
 */
export function nibpViewOf(state: NibpState, nowMs: number): NibpView {
  const { lastResult } = state;
  const shown = state.dashes || lastResult === undefined ? undefined : lastResult;
  return {
    shown:
      shown === undefined
        ? undefined
        : { systolic: shown.systolic, diastolic: shown.diastolic, mean: shown.mean },
    mode: shown === undefined ? state.mode : shown.mode,
    resultAtMs: shown?.atMs,
    cuffMmHg: state.phase === "idle" ? undefined : Math.round(pressureAt(state.cuff, nowMs)),
    stat: state.stat !== undefined,
    bar: barOf(state, nowMs),
    autoFill: autoFillOf(state, nowMs),
    message: state.message,
  };
}
