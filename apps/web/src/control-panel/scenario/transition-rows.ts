import type { Translator } from "@openresus/i18n";
import type { ScenarioProgress, TransitionProgress, TransitionSource } from "@openresus/protocol";

import { countdownText, elapsedShareNow, leftNowMs } from "./scenario-time.js";

/** Translates one key. */
type Translate = Translator["t"];

/** A transition of the phase as its row shows it. */
export interface TransitionRowModel {
  readonly index: number;
  readonly source: TransitionSource;
  /** The source badge: Monitor, Task, Patient, Time, Instructor. */
  readonly sourceWord: string;
  /** The tooltip that says what the source is. */
  readonly sourceHint: string;
  /** The title of the target phase. */
  readonly target: string;
  /** The label of the transition, with what a task transition still waits for. */
  readonly label: string;
  /** The countdown of a time transition. */
  readonly countdown: string | undefined;
  /** How much of its time has passed, 0 to 1, for a time transition of a deterioration; else 0. */
  readonly fill: number;
  readonly deterioration: boolean;
  /** The pending or the proposed transition. */
  readonly proposed: boolean;
  /** Cancelled or rejected: it stays so until the phase is left. */
  readonly suppressed: boolean;
  readonly accessibleName: string;
}

function sourceWordOf(t: Translate, source: TransitionSource): string {
  switch (source) {
    case "monitor":
      return t("controlPanel.scenario.source.monitor");
    case "task":
      return t("controlPanel.scenario.source.task");
    case "patient":
      return t("controlPanel.scenario.source.patient");
    case "time":
      return t("controlPanel.scenario.source.time");
    case "instructor":
      return t("controlPanel.scenario.source.instructor");
    default: {
      const unexpected: never = source;
      return unexpected;
    }
  }
}

function sourceHintOf(t: Translate, source: TransitionSource): string {
  switch (source) {
    case "monitor":
      return t("controlPanel.scenario.source.monitorHint");
    case "task":
      return t("controlPanel.scenario.source.taskHint");
    case "patient":
      return t("controlPanel.scenario.source.patientHint");
    case "time":
      return t("controlPanel.scenario.source.timeHint");
    case "instructor":
      return t("controlPanel.scenario.source.instructorHint");
    default: {
      const unexpected: never = source;
      return unexpected;
    }
  }
}

/** The label of the transition; a task transition adds the tasks it still waits for. */
function labelOf(t: Translate, transition: TransitionProgress): string {
  return transition.blockedBy === undefined
    ? transition.label
    : t("controlPanel.scenario.card.waiting", {
        label: transition.label,
        blocked: transition.blockedBy,
      });
}

/** The time left and the elapsed share of a time transition now. */
interface TimeText {
  readonly countdown: string;
  readonly fill: number;
}

function timeOf(
  view: ScenarioProgress,
  transition: TransitionProgress,
  liveMs: number,
): TimeText | undefined {
  if (transition.source !== "time" || transition.countdownMs === undefined) {
    return undefined;
  }
  const left = leftNowMs(view.scenarioMs, transition.countdownMs, liveMs);
  return {
    countdown: countdownText(left),
    fill: elapsedShareNow(transition.progress ?? 0, transition.countdownMs, left),
  };
}

/**
 * The row of one transition at the scenario time `liveMs`.
 *
 * @param t - The page translator.
 * @param view - The view of the scenario.
 * @param transition - The transition of the current phase.
 * @param liveMs - The scenario time now ({@link import("./scenario-time.js").liveScenarioMs}).
 */
export function transitionRowOf(
  t: Translate,
  view: ScenarioProgress,
  transition: TransitionProgress,
  liveMs: number,
): TransitionRowModel {
  const time = timeOf(view, transition, liveMs);
  const sourceWord = sourceWordOf(t, transition.source);
  const label = labelOf(t, transition);
  return {
    index: transition.index,
    source: transition.source,
    sourceWord,
    sourceHint: sourceHintOf(t, transition.source),
    target: transition.toTitle,
    label,
    countdown: time?.countdown,
    fill: transition.deterioration && time !== undefined ? time.fill : 0,
    deterioration: transition.deterioration,
    proposed: transition.proposed,
    suppressed: transition.suppressed,
    accessibleName: t("controlPanel.scenario.card.transitionName", {
      target: transition.toTitle,
      source: sourceWord,
      label,
    }),
  };
}

/**
 * The rows of the transitions of the current phase, in the order of the scenario file.
 *
 * @param t - The page translator.
 * @param view - The view of the scenario.
 * @param liveMs - The scenario time now.
 */
export function transitionRowsOf(
  t: Translate,
  view: ScenarioProgress,
  liveMs: number,
): readonly TransitionRowModel[] {
  return view.current.transitions.map((transition) => transitionRowOf(t, view, transition, liveMs));
}
