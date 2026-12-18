import { catalogues, createTranslator } from "@openresus/i18n";
import { EventLogEntrySchema } from "@openresus/protocol";
import type { EventLogEntry } from "@openresus/protocol";
import { evaluateChecklist, foldTimeline, pacingRows } from "@openresus/timeline";
import type { CriterionEvaluation, PacingRow, TimelineItem } from "@openresus/timeline";

import { ABCDE_TEST_CHECKLIST } from "../checklist/abcde-test-checklist.test-support.js";
import { categoriesOf } from "../checklist/checklist-categories.js";
import { rowOf } from "../checklist/row-model.js";

import type { CategoryModel } from "../checklist/checklist-categories.js";
import type { RowModel } from "../checklist/row-model.js";
import type { FormatContext } from "./formatter-support.js";

/** The run of the model tests started at this session time. */
export const STARTED_MS = 10_000;

/** Parses a plain entry of the log. */
export function logEntry(
  seq: number,
  type: string,
  payload: Readonly<Record<string, unknown>>,
  at: number,
  source: "instructor" | "device" | "server" = "instructor",
  deviceInstanceId?: string,
): EventLogEntry {
  return EventLogEntrySchema.parse({
    seq,
    type,
    payload,
    sessionTimeMs: at,
    source,
    ...(deviceInstanceId === undefined ? {} : { deviceInstanceId }),
  });
}

/**
 * A format context in English with the ABCDE test checklist as the checklist of the session; the
 * run started at {@link STARTED_MS} unless given.
 */
export function contextOf(
  locale: "en" | "cs" = "en",
  startedAtMs: number | null = STARTED_MS,
): FormatContext {
  return {
    t: createTranslator({ locale, catalogues }).t,
    locale,
    startedAtMs,
    devices: [],
    modelNameOf: () => "MonitorL15",
    checklist: ABCDE_TEST_CHECKLIST,
  };
}

/** The timeline, the categories and the evaluation of the ABCDE test checklist for a log. */
export interface ModelFixture {
  readonly items: readonly TimelineItem[];
  readonly categories: readonly CategoryModel[];
  readonly evaluations: readonly CriterionEvaluation[];
  /** The derived pacing rows, read without an end time (no trailing "set" row). */
  readonly pacing: readonly PacingRow[];
}

/**
 * Folds a log and evaluates the ABCDE test checklist against it.
 *
 * @param entries - The entries of the log.
 * @returns What the models read.
 */
export function modelOf(entries: readonly EventLogEntry[]): ModelFixture {
  const checklist = ABCDE_TEST_CHECKLIST;
  const items = foldTimeline(entries);
  return {
    items,
    categories: categoriesOf(checklist, "en"),
    evaluations: evaluateChecklist(checklist, items),
    pacing: pacingRows(items),
  };
}

/**
 * The rows of the ABCDE test checklist for a fixture, as the panel "Tasks" builds them.
 *
 * @param fixture - The timeline, categories and evaluation.
 * @param locale - The language of the texts.
 * @returns The rows by criterion id.
 */
export function rowsOf(
  fixture: ModelFixture,
  locale: "en" | "cs" = "en",
): ReadonlyMap<string, RowModel> {
  const context = {
    ...contextOf(locale),
    nowMs: 200_000,
    itemsBySeq: new Map(fixture.items.map((item) => [item.seq, item])),
  };
  const entries = fixture.categories.flatMap((category) =>
    category.criteria.flatMap((criterion) => {
      const evaluation = fixture.evaluations.find((entry) => entry.criterionId === criterion.id);
      return evaluation === undefined
        ? []
        : [[criterion.id, rowOf(context, criterion, evaluation)] as const];
    }),
  );
  return new Map(entries);
}
