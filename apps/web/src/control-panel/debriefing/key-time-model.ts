import { pausedBetween } from "@openresus/timeline";
import type { CriterionEvaluation, KeyTime, KeyTimes, PauseInterval } from "@openresus/timeline";

import { formatRunTime } from "../shell/format-run-time.js";

import type { Translate } from "./formatter-support.js";

/** The id of a tile: one of the six key times, or `task:<id>` for a key task of the scenario (DB-01). */
export type KeyTileId =
  "cpr" | "firstShock" | "adrenaline" | "shocks" | "rosc" | "runLength" | `task:${string}`;

/** One key-time tile: a small label, a large value and a small detail line (DB-02). */
export interface KeyTileModel {
  readonly id: KeyTileId;
  readonly label: string;
  readonly value: string;
  readonly detail: string;
}

function timeText(t: Translate, time: KeyTime): string {
  return time.preparation ? t("controlPanel.shell.beforeRun") : formatRunTime(time.durationMs);
}

function missing(t: Translate, id: KeyTileId, label: string): KeyTileModel {
  return {
    id,
    label,
    value: t("controlPanel.debriefing.keyTimes.none"),
    detail: t("controlPanel.debriefing.keyTimes.notYet"),
  };
}

function cprTile(t: Translate, time: KeyTime | null): KeyTileModel {
  const label = t("controlPanel.debriefing.keyTimes.cpr.label");
  if (time === null) {
    return missing(t, "cpr", label);
  }
  const value = timeText(t, time);
  return {
    id: "cpr",
    label,
    value,
    detail: time.preparation
      ? value
      : t("controlPanel.debriefing.keyTimes.cpr.detail", { time: value }),
  };
}

function firstShockTile(t: Translate, shock: KeyTimes["firstShock"]): KeyTileModel {
  const label = t("controlPanel.debriefing.keyTimes.firstShock.label");
  if (shock === null) {
    return missing(t, "firstShock", label);
  }
  const value = timeText(t, shock);
  return {
    id: "firstShock",
    label,
    value,
    detail: t("controlPanel.debriefing.keyTimes.firstShock.detail", {
      time: value,
      energy: shock.energyJ,
    }),
  };
}

function adrenalineTile(t: Translate, dose: KeyTimes["adrenaline"]): KeyTileModel {
  const label = t("controlPanel.debriefing.keyTimes.adrenaline.label");
  if (dose === null) {
    return missing(t, "adrenaline", label);
  }
  const value = timeText(t, dose);
  return {
    id: "adrenaline",
    label,
    value,
    detail: t("controlPanel.debriefing.keyTimes.adrenaline.detail", {
      time: value,
      count: dose.doses,
    }),
  };
}

function shocksTile(t: Translate, shocks: KeyTimes["shocks"]): KeyTileModel {
  const label = t("controlPanel.debriefing.keyTimes.shocks.label");
  if (shocks.count === 0) {
    return missing(t, "shocks", label);
  }
  return {
    id: "shocks",
    label,
    value: String(shocks.count),
    detail: t("controlPanel.debriefing.keyTimes.shocks.detail", {
      energies: shocks.energiesJ.map(String).join(" · "),
    }),
  };
}

function roscTile(t: Translate, rosc: KeyTime | null): KeyTileModel {
  const label = t("controlPanel.debriefing.keyTimes.rosc.label");
  if (rosc === null) {
    return missing(t, "rosc", label);
  }
  const value = timeText(t, rosc);
  return {
    id: "rosc",
    label,
    value,
    detail: rosc.preparation
      ? value
      : t("controlPanel.debriefing.keyTimes.rosc.detail", { time: value }),
  };
}

function runLengthTile(t: Translate, length: KeyTimes["runLength"]): KeyTileModel {
  const label = t("controlPanel.debriefing.keyTimes.runLength.label");
  if (length.kind === "none") {
    return missing(t, "runLength", label);
  }
  return {
    id: "runLength",
    label,
    value: formatRunTime(length.durationMs),
    detail:
      length.kind === "ended"
        ? t("controlPanel.debriefing.keyTimes.runLength.ended")
        : t("controlPanel.debriefing.keyTimes.runLength.running"),
  };
}

/**
 * The six tiles of the debriefing, in order: to CPR, to the first shock, to the first adrenaline,
 * the shocks, to ROSC and the length of the run. A tile without data shows "–" and "not yet"
 * (DB-02). An event from preparation shows the preparation word.
 *
 * @param t - Translator.
 * @param times - The key times.
 * @returns The tiles.
 */
export function keyTiles(t: Translate, times: KeyTimes): readonly KeyTileModel[] {
  return [
    cprTile(t, times.cpr),
    firstShockTile(t, times.firstShock),
    adrenalineTile(t, times.adrenaline),
    shocksTile(t, times.shocks),
    roscTile(t, times.rosc),
    runLengthTile(t, times.runLength),
  ];
}

/** A key task of the scenario: its label and the time limit from the entry of its phase, if any. */
export interface KeyTask {
  readonly id: string;
  readonly label: string;
  readonly deadlineMs: number | undefined;
}

/** What {@link keyTaskTiles} reads. */
export interface KeyTaskInput {
  readonly tasks: readonly KeyTask[];
  readonly evaluations: readonly CriterionEvaluation[];
  /** The session time the scenario started at; `null` when the log has no start. */
  readonly scenarioStartMs: number | null;
  readonly pauses: readonly PauseInterval[];
}

function keyTaskTile(t: Translate, task: KeyTask, input: KeyTaskInput): KeyTileModel {
  const id: KeyTileId = `task:${task.id}`;
  const label = t("controlPanel.debriefing.keyTimes.task.label", { task: task.label });
  const evaluation = input.evaluations.find((entry) => entry.criterionId === task.id);
  const { scenarioStartMs } = input;
  if (evaluation?.state !== "met" || evaluation.atMs === null || scenarioStartMs === null) {
    return {
      id,
      label,
      value: t("controlPanel.debriefing.keyTimes.none"),
      detail: t("controlPanel.debriefing.keyTimes.task.notDone"),
    };
  }
  const durationMs = Math.max(
    0,
    evaluation.atMs -
      scenarioStartMs -
      pausedBetween(input.pauses, scenarioStartMs, evaluation.atMs),
  );
  const limit = task.deadlineMs === undefined ? undefined : formatRunTime(task.deadlineMs);
  let detail = "";
  if (limit !== undefined) {
    detail = evaluation.late
      ? t("controlPanel.debriefing.keyTimes.task.late", { limit })
      : t("controlPanel.debriefing.keyTimes.task.onTime", { limit });
  }
  return { id, label, value: formatRunTime(durationMs), detail };
}

/**
 * One tile per key task of the scenario (DB-01), after the six key times: "To <task>", the run time
 * from the start of the scenario to the moment the task was met, with the time limit and "on time"
 * or "late" when the task has one, and "not done" when it was not met.
 *
 * @param t - Translator.
 * @param input - The key tasks, their evaluation and the start of the scenario.
 * @returns The tiles, in the order of the key tasks.
 */
export function keyTaskTiles(t: Translate, input: KeyTaskInput): readonly KeyTileModel[] {
  return input.tasks.map((task) => keyTaskTile(t, task, input));
}
