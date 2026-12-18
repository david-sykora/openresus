import type { TranslationKey } from "@openresus/i18n";
import type { RunState } from "@openresus/protocol";

/** The three looks of the run row of the timer slot. */
export type RunRow = "ready" | "running" | "paused";

/** The command each look sends: start in preparation, pause while running, resume while paused. */
export type RunRowCommand = "startRun" | "pauseRun" | "resumeRun";

/**
 * The look of the run row for a run state. Preparation, and a run that is not known yet, is
 * `ready`; a paused run is `paused` (RP-01).
 *
 * @param run - `session:state.run`.
 */
export function runRowOf(run: RunState | undefined): RunRow {
  if (run === undefined || run.phase === "preparation") {
    return "ready";
  }
  return run.paused ? "paused" : "running";
}

/** The command of the button of each look. */
export const RUN_ROW_COMMAND: Readonly<Record<RunRow, RunRowCommand>> = {
  ready: "startRun",
  running: "pauseRun",
  paused: "resumeRun",
};

/** The caption of each look. */
export const RUN_ROW_CAPTION = {
  ready: "controlPanel.run.dock.timer.ready",
  running: "controlPanel.run.dock.timer.run",
  paused: "controlPanel.run.dock.timer.paused",
} as const satisfies Readonly<Record<RunRow, TranslationKey>>;

/** The accessible name of the button of each look. */
export const RUN_ROW_ACTION = {
  ready: "controlPanel.run.dock.timer.start",
  running: "controlPanel.run.dock.timer.pause",
  paused: "controlPanel.run.dock.timer.resume",
} as const satisfies Readonly<Record<RunRow, TranslationKey>>;
