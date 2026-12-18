import type { Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { Checklist, ChecklistDeadline, ChecklistItem, TextLocale } from "@openresus/protocol";
import type { CriterionEvaluation, TimelineItem } from "@openresus/timeline";

import { formatRunTime } from "../shell/format-run-time.js";
import { checklistItemLabel } from "../shell/message-keys.js";
import { runMsAt } from "../shell/run-clock.js";
import { evidenceText, sourceWord, timeWord } from "./evidence-text.js";

import type { EvidenceContext } from "./evidence-text.js";

/** Translates one key. */
type Translate = Translator["t"];

/** What a tap on the row does. */
export type RowAction = "mark" | "manual" | "auto";

/** The deadline note at the right of a row. */
export interface DeadlineModel {
  readonly text: string;
  /** A time limit that passed while the item is not done: "overdue" in the warn colour. */
  readonly overdue: boolean;
}

/** A criterion as the row shows it. */
export interface RowModel {
  readonly id: ChecklistItem["id"];
  readonly name: string;
  readonly state: CriterionEvaluation["state"];
  readonly action: RowAction;
  /** The accessible name: the item and its state in words. */
  readonly accessibleName: string;
  /** The second line: time and source, or the state word. */
  readonly line: string;
  /** "AUTO", "AUTO · confirmed", or none. */
  readonly badge: string | undefined;
  readonly deadline: DeadlineModel | undefined;
  /** "late by m:ss" for a criterion met after its deadline from the entry of its phase; else `undefined`. */
  readonly late: string | undefined;
  /** "Evidence: …" for a criterion that has evidence in the log. */
  readonly evidence: string | undefined;
}

/** What the rows need besides the evaluation. */
export interface RowContext extends EvidenceContext {
  /** The current session time, for a deadline that passed. */
  readonly nowMs: number;
  /** The timeline by `seq`, to find the evidence of a criterion. */
  readonly itemsBySeq: ReadonlyMap<number, TimelineItem>;
}

function durationText(t: Translate, ms: number): string {
  const seconds = ms / 1000;
  if (ms % 60_000 === 0) {
    return t("controlPanel.checklist.duration.minutes", { count: ms / 60_000 });
  }
  return ms < 60_000
    ? t("controlPanel.checklist.duration.seconds", { count: seconds })
    : formatRunTime(ms);
}

function deadlineOf(
  context: RowContext,
  deadline: ChecklistDeadline | undefined,
  evaluation: CriterionEvaluation,
): DeadlineModel | undefined {
  if (deadline === undefined) {
    return undefined;
  }
  const { t } = context;
  if (deadline.from === "phaseEntry") {
    // A deadline from the entry of a phase shows as "late" once the criterion is met late (lateOf).
    return undefined;
  }
  // The limit is a run time: paused time does not count towards it.
  const overdue =
    evaluation.state === "notDone" &&
    context.startedAtMs !== null &&
    runMsAt(
      { startedAtMs: context.startedAtMs, endedAtMs: null, pauses: context.pauses ?? [] },
      context.nowMs,
    ) > deadline.ms;
  return overdue
    ? { text: t("controlPanel.checklist.deadlineOverdue"), overdue: true }
    : {
        text: t("controlPanel.checklist.deadlineWithin", { time: durationText(t, deadline.ms) }),
        overdue: false,
      };
}

function lateOf(t: Translate, evaluation: CriterionEvaluation): string | undefined {
  return evaluation.late && evaluation.lateByMs !== null
    ? t("controlPanel.checklist.late", { time: formatRunTime(evaluation.lateByMs) })
    : undefined;
}

function isPreparation(context: RowContext, atMs: number): boolean {
  return context.startedAtMs === null || atMs < context.startedAtMs;
}

function accessibleName(
  context: RowContext,
  name: string,
  evaluation: CriterionEvaluation,
): string {
  const { t } = context;
  const atMs = evaluation.atMs ?? 0;
  const time = timeWord(context, atMs);
  const preparation = isPreparation(context, atMs);
  const prefix = { item: name };
  if (evaluation.state === "notDone") {
    return t("controlPanel.checklist.name.notDone", prefix);
  }
  if (evaluation.state === "notMet") {
    return t("controlPanel.checklist.name.notMet", prefix);
  }
  if (evaluation.source === "auto") {
    return preparation
      ? t("controlPanel.checklist.name.autoPreparation", prefix)
      : t("controlPanel.checklist.name.auto", { ...prefix, time });
  }
  if (evaluation.evidenceSeq !== null) {
    return preparation
      ? t("controlPanel.checklist.name.confirmedPreparation", prefix)
      : t("controlPanel.checklist.name.confirmed", { ...prefix, time });
  }
  return preparation
    ? t("controlPanel.checklist.name.metPreparation", prefix)
    : t("controlPanel.checklist.name.met", { ...prefix, time });
}

function lineOf(
  context: RowContext,
  evaluation: CriterionEvaluation,
  evidence: TimelineItem | undefined,
): string {
  const { t } = context;
  if (evaluation.state === "notDone") {
    return t("controlPanel.checklist.state.notDone");
  }
  if (evaluation.state === "notMet") {
    return t("controlPanel.checklist.state.notMet");
  }
  const time = timeWord(context, evaluation.atMs ?? 0);
  if (evaluation.source === "auto" && evidence !== undefined) {
    return t("controlPanel.checklist.line.auto", { time, source: sourceWord(context, evidence) });
  }
  return evaluation.evidenceSeq === null
    ? t("controlPanel.checklist.line.manual", { time })
    : t("controlPanel.checklist.line.confirmed", { time });
}

function badgeOf(t: Translate, evaluation: CriterionEvaluation): string | undefined {
  if (evaluation.autoPending) {
    return t("controlPanel.checklist.auto");
  }
  return evaluation.state === "met" && evaluation.evidenceSeq !== null
    ? t("controlPanel.checklist.autoConfirmed")
    : undefined;
}

function actionOf(evaluation: CriterionEvaluation): RowAction {
  if (evaluation.autoPending) {
    return "auto";
  }
  return evaluation.state === "met" ? "manual" : "mark";
}

/**
 * Turns the evaluation of one criterion into what its row shows and what a tap on it does.
 *
 * @param context - Translator, run start, time, devices and the timeline.
 * @param criterion - The criterion of the checklist.
 * @param evaluation - Its evaluation.
 * @returns The row.
 */
export function rowOf(
  context: RowContext,
  criterion: ChecklistItem,
  evaluation: CriterionEvaluation,
): RowModel {
  const name = checklistItemLabel(criterion, context.locale);
  const evidenceItem =
    evaluation.evidenceSeq === null ? undefined : context.itemsBySeq.get(evaluation.evidenceSeq);
  return {
    id: criterion.id,
    name,
    state: evaluation.state,
    action: actionOf(evaluation),
    accessibleName: accessibleName(context, name, evaluation),
    line: lineOf(context, evaluation, evidenceItem),
    badge: badgeOf(context.t, evaluation),
    deadline: deadlineOf(context, criterion.deadline, evaluation),
    late: lateOf(context.t, evaluation),
    evidence:
      evidenceItem === undefined
        ? undefined
        : context.t("controlPanel.checklist.evidenceLine", {
            text: evidenceText(context, evidenceItem),
          }),
  };
}

/**
 * The title of a checklist in the language of the viewer.
 *
 * @param checklist - The checklist.
 * @param locale - The language of the viewer.
 * @returns The title to show.
 */
export function titleOf(checklist: Checklist, locale: TextLocale): string {
  return resolveLocalizedText(checklist.title, locale);
}
