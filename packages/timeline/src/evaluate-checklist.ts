import type { Checklist, ChecklistItem, ChecklistMatcher, CriterionId } from "@openresus/protocol";

import { latenessReader } from "./checklist-lateness.js";

import type { LatenessReader } from "./checklist-lateness.js";
import type { TimelineItem } from "./timeline-types.js";

/** Where a criterion stands: not done yet, met, or marked as not met. */
export type CriterionState = "notDone" | "met" | "notMet";

/** What put a criterion in its state: a matching entry of the log (`auto`) or a mark by hand. */
export type CriterionSource = "auto" | "manual";

/** The evaluation of one criterion of a checklist. There is no score. */
export interface CriterionEvaluation {
  /** The criterion. */
  readonly criterionId: CriterionId;
  /** `notDone`, `met` or `notMet`. */
  readonly state: CriterionState;
  /** The effective session time the criterion was met or missed at; `null` when not done. */
  readonly atMs: number | null;
  /** `auto` for a tick from a matching entry, `manual` for a mark by hand, `null` when not done. */
  readonly source: CriterionSource | null;
  /**
   * `seq` of the entry that is the automatic evidence: the matching entry of an `auto` tick, and
   * the one a manual `met` mark confirmed (shown as "confirmed"); `null` otherwise.
   */
  readonly evidenceSeq: number | null;
  /** `true` for an automatic tick that no later manual mark has confirmed, changed or cleared. */
  readonly autoPending: boolean;
  /** `true` when the criterion is met after its `phaseEntry` deadline (still met); `false` without such a deadline. */
  readonly late: boolean;
  /** Milliseconds of run time past the deadline when `late`; `null` otherwise. */
  readonly lateByMs: number | null;
}

/** A mark by hand on one criterion that was not retracted, with its place in the log. */
interface Mark {
  readonly seq: number;
  readonly timeMs: number;
  readonly criterionId: CriterionId;
  readonly mark: "met" | "notMet" | "clear";
}

/** An evaluation before the lateness is read. */
type BaseEvaluation = Omit<CriterionEvaluation, "late" | "lateByMs">;

const NOT_DONE: Omit<BaseEvaluation, "criterionId"> = {
  state: "notDone",
  atMs: null,
  source: null,
  evidenceSeq: null,
  autoPending: false,
};

function byTimeThenSeq(left: TimelineItem, right: TimelineItem): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

/**
 * The `seq` of the latest `selectChecklist` entry that selected the checklist; `-1` when the log
 * has none, so a checklist that was never selected in the log keeps all its marks (FD-05).
 */
function selectionBarrier(checklist: Checklist, items: readonly TimelineItem[]): number {
  return items.reduce((barrier, item) => {
    const { entry } = item;
    return entry.type === "selectChecklist" && entry.payload.checklistId === checklist.id
      ? Math.max(barrier, item.seq)
      : barrier;
  }, -1);
}

function marksOf(items: readonly TimelineItem[], barrier: number): readonly Mark[] {
  return items.flatMap((item): readonly Mark[] => {
    const { entry } = item;
    if (entry.type !== "markCriterion" || item.retracted || item.seq <= barrier) {
      return [];
    }
    const { criterionId, mark } = entry.payload;
    return [{ seq: item.seq, timeMs: item.timeMs, criterionId, mark }];
  });
}

/**
 * The fields of an item a matcher can compare: the values of a `recordEvent` after the amendments
 * (an amended dose counts), else the payload of the stored entry.
 */
function payloadOf(item: TimelineItem): unknown {
  if (item.record === null) {
    return item.entry.payload;
  }
  const { catalogueItemId, doseText, route, text } = item.record;
  return {
    ...(catalogueItemId === null ? {} : { catalogueItemId }),
    ...(doseText === null ? {} : { doseText }),
    ...(route === null ? {} : { route }),
    ...(text === null ? {} : { text }),
  };
}

/** The value at a dotted path (`flags.cprInProgress`) of plain objects; `undefined` when absent. */
function valueAt(payload: unknown, path: string): unknown {
  let current: unknown = payload;
  for (const segment of path.split(".")) {
    if (typeof current !== "object" || current === null || !Object.hasOwn(current, segment)) {
      return undefined;
    }
    current = Reflect.get(current, segment);
  }
  return current;
}

function hasCatalogueItem(matcher: ChecklistMatcher, item: TimelineItem): boolean {
  const { catalogueItemIds } = matcher;
  if (catalogueItemIds === undefined) {
    return true;
  }
  const id = item.record?.catalogueItemId;
  return id !== null && id !== undefined && catalogueItemIds.includes(id);
}

/**
 * Tells whether one timeline item meets a matcher: the entry type, the catalogue items, the equal
 * fields and the lower bounds. The same test ticks a criterion and fires a `monitor` transition of
 * a scenario.
 *
 * @param matcher - The matcher.
 * @param item - An item of the timeline.
 * @returns `true` when the item meets the matcher (`nth` is not looked at).
 */
export function matchesChecklistMatcher(matcher: ChecklistMatcher, item: TimelineItem): boolean {
  if (item.entry.type !== matcher.entryType || !hasCatalogueItem(matcher, item)) {
    return false;
  }
  const payload = payloadOf(item);
  const equal = Object.entries(matcher.payloadEquals ?? {}).every(
    ([path, expected]) => valueAt(payload, path) === expected,
  );
  return (
    equal &&
    Object.entries(matcher.payloadAtLeast ?? {}).every(([path, bound]) => {
      const value = valueAt(payload, path);
      return typeof value === "number" && value >= bound;
    })
  );
}

/**
 * The entry that ticks a criterion by itself: the `nth` (default first), in the order of the
 * timeline, of the entries after `clearSeq` that were not retracted and match.
 */
function autoEvidence(
  criterion: ChecklistItem,
  ordered: readonly TimelineItem[],
  clearSeq: number,
): TimelineItem | undefined {
  const { matcher } = criterion;
  if (matcher === undefined) {
    return undefined;
  }
  const found = ordered.filter(
    (item) => !item.retracted && item.seq > clearSeq && matchesChecklistMatcher(matcher, item),
  );
  return found.at((matcher.nth ?? 1) - 1);
}

function latestOf(marks: readonly Mark[]): Mark | undefined {
  return marks.reduce<Mark | undefined>(
    (latest, mark) => (latest === undefined || mark.seq > latest.seq ? mark : latest),
    undefined,
  );
}

function clearBarrier(marks: readonly Mark[]): number {
  return marks
    .filter((mark) => mark.mark === "clear")
    .reduce((barrier, mark) => Math.max(barrier, mark.seq), -1);
}

function evaluateCriterion(
  criterion: ChecklistItem,
  ordered: readonly TimelineItem[],
  allMarks: readonly Mark[],
): BaseEvaluation {
  const marks = allMarks.filter((mark) => mark.criterionId === criterion.id);
  const evidence = autoEvidence(criterion, ordered, clearBarrier(marks));
  const latest = latestOf(marks);
  if (latest?.mark === "met") {
    return {
      criterionId: criterion.id,
      state: "met",
      atMs: latest.timeMs,
      source: "manual",
      evidenceSeq: evidence?.seq ?? null,
      autoPending: false,
    };
  }
  if (latest?.mark === "notMet") {
    return {
      criterionId: criterion.id,
      state: "notMet",
      atMs: latest.timeMs,
      source: "manual",
      evidenceSeq: null,
      autoPending: false,
    };
  }
  if (evidence === undefined) {
    return { criterionId: criterion.id, ...NOT_DONE };
  }
  return {
    criterionId: criterion.id,
    state: "met",
    atMs: evidence.timeMs,
    source: "auto",
    evidenceSeq: evidence.seq,
    autoPending: true,
  };
}

/**
 * Evaluates the criteria of a checklist against the timeline of a run. A pure function of its
 * arguments: it reads no clock, and the result does not depend on the order of `items`.
 *
 * - **Automatic tick.** A criterion with a `matcher` is met by the `nth` (default first) entry,
 *   in the order of the timeline, that was not retracted and has the matcher's `entryType`, the
 *   `catalogueItemIds` and equal `payloadEquals` fields (the values of a `recordEvent` after the
 *   amendments). Its effective time is `atMs`; `source` is `auto` and `autoPending` is `true`.
 * - **Marks by hand.** The latest mark (by `seq`) that was not retracted wins. `met` is a manual
 *   `met` that keeps the automatic evidence when there is one (`evidenceSeq`, shown as
 *   confirmed); `notMet` is `notMet`; `clear` takes the mark back: automatic matches from
 *   entries with a `seq` below the clear's are ignored, a later matching entry ticks again.
 *   A retracted mark is ignored, and so is a mark on a criterion the checklist does not have.
 * - **Change of list.** Only the marks logged after the latest `selectChecklist` entry that
 *   selected this checklist count (FD-05); the marks of a list selected before stay in the log
 *   (it is append-only) and are ignored. A checklist that no entry of the log selected keeps all
 *   its marks.
 * - **Lower bounds.** A matcher's `payloadAtLeast` fields count when the payload value is a number
 *   that is at least the bound (a 200 J shock meets a 150 J bound, a 120 J shock does not).
 * - **Lateness.** A criterion met after its `phaseEntry` deadline stays met and gets `late` and
 *   `lateByMs`; the deadline is measured from the `scenarioPhaseEntered` entry of its phase in run
 *   time (paused time does not count). Without such a deadline or entry it is never late.
 * - **Preparation.** Entries from before the run started count like any other entry; the
 *   function knows nothing of the run.
 *
 * There are no points, weights or pass rules.
 *
 * @param checklist - The checklist.
 * @param items - The timeline from `foldTimeline`, in any order.
 * @returns One evaluation per criterion, in the order of the checklist.
 */
export function evaluateChecklist(
  checklist: Checklist,
  items: readonly TimelineItem[],
): readonly CriterionEvaluation[] {
  const ordered = [...items].sort(byTimeThenSeq);
  const marks = marksOf(ordered, selectionBarrier(checklist, ordered));
  const lateness: LatenessReader = latenessReader(ordered);
  return checklist.items.map((criterion): CriterionEvaluation => {
    const base = evaluateCriterion(criterion, ordered, marks);
    return { ...base, ...lateness.of(criterion, base.state === "met" ? base.atMs : null) };
  });
}
