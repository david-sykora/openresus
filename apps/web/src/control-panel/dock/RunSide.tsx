import { Show } from "solid-js";

import type { RunState } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { formatRunTime } from "../shell/format-run-time.js";
import { runElapsedMs } from "../shell/run-clock.js";
import styles from "./dock.module.css";
import { RUN_ROW_ACTION, RUN_ROW_CAPTION, RUN_ROW_COMMAND, runRowOf } from "./timer-model.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { RunRow } from "./timer-model.js";
import type { Component } from "solid-js";

/** Props of {@link RunSide}. */
export interface RunSideProps {
  readonly client: InstructorSessionClient;
  readonly enabled: boolean;
  /** The session time now. */
  readonly nowMs: number;
}

/** Props of the icon of the run button. */
interface RunIconProps {
  readonly row: RunRow;
}

/** The icon of the run button: a triangle to start or resume, two bars to pause. */
const RunIcon: Component<RunIconProps> = (props) => (
  <svg class={styles["runIcon"]} viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
    <Show when={props.row === "running"} fallback={<path d="M6 3.5v13l11-6.5z" />}>
      <path d="M5 3h3.5v14H5zM11.5 3H15v14h-3.5z" />
    </Show>
  </svg>
);

/** The run time "m:ss" or "mm:ss" is at most this long; from one hour it reads "h:mm:ss" and the card of a phone gives the time its own row. */
const SHORT_RUN_TIME_LENGTH = 5;

/**
 * The run side of the time card (MX-81): the label "ready", "run" or "paused", the run time (paused
 * time left out) and a 44 px button that starts, pauses or resumes the run. The button is not drawn
 * once the run has ended (the dock is gone then, MX-83).
 */
export const RunSide: Component<RunSideProps> = (props) => {
  const { t } = useTranslator();
  const run = (): RunState | undefined => props.client.sessionState()?.run;
  const row = (): RunRow => runRowOf(run());
  const runTime = (): string => {
    const state = run();
    return formatRunTime(state === undefined ? 0 : runElapsedMs(state, props.nowMs));
  };
  return (
    <div
      class={styles["runSide"]}
      data-state={row()}
      data-hours={runTime().length > SHORT_RUN_TIME_LENGTH ? "" : undefined}
      role="group"
      aria-label={t("controlPanel.run.dock.timer.label")}
    >
      <span class={styles["runText"]}>
        <span class={styles["runCaption"]} data-testid="timer-caption">
          {t(RUN_ROW_CAPTION[row()])}
        </span>
        <span class={styles["runTime"]} data-testid="timer-time">
          {runTime()}
        </span>
      </span>
      <Show when={run()?.phase !== "ended"}>
        <button
          type="button"
          class={styles["runButton"]}
          aria-label={t(RUN_ROW_ACTION[row()])}
          disabled={!props.enabled}
          onClick={() => {
            if (props.enabled) {
              void props.client.send({ type: RUN_ROW_COMMAND[row()] });
            }
          }}
        >
          <RunIcon row={row()} />
        </button>
      </Show>
    </div>
  );
};
