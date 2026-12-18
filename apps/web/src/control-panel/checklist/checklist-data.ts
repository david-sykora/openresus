import { createMemo } from "solid-js";

import type { Checklist } from "@openresus/protocol";
import { evaluateChecklist, foldCategoryNotes, foldTimeline } from "@openresus/timeline";
import type { CriterionEvaluation, TimelineItem } from "@openresus/timeline";

import { useTranslator } from "../../i18n/translator-context.js";
import { useTextLocale } from "../../i18n/use-text-locale.js";
import { useServices } from "../../services/services-context.js";
import { modelNamer } from "../preparation/default-monitor-model.js";
import { createRunClock } from "../shell/run-clock.js";
import { categoriesOf } from "./checklist-categories.js";
import { rowOf } from "./row-model.js";
import { scenarioChecklist } from "./scenario-checklist.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CategoryModel } from "./checklist-categories.js";
import type { RowContext, RowModel } from "./row-model.js";
import type { Accessor } from "solid-js";

/** What the panel "Tasks" and the debriefing show, derived from the session state and the event log. */
export interface ChecklistData {
  /** The selected checklist; `undefined` when none is selected. */
  readonly checklist: Accessor<Checklist | undefined>;
  readonly categories: Accessor<readonly CategoryModel[]>;
  /** The evaluation of each criterion. */
  readonly evaluations: Accessor<readonly CriterionEvaluation[]>;
  /** The rows by criterion id. */
  readonly rows: Accessor<ReadonlyMap<string, RowModel>>;
  /** The saved note of each category. */
  readonly notes: Accessor<ReadonlyMap<string, string>>;
  /** The folded timeline of the whole log. */
  readonly items: Accessor<readonly TimelineItem[]>;
}

function itemsBySeq(items: readonly TimelineItem[]): ReadonlyMap<number, TimelineItem> {
  return new Map(items.map((item) => [item.seq, item]));
}

/** A state the instructor has just chosen and the server has not confirmed yet. */
export interface LocalMark {
  readonly state: CriterionEvaluation["state"];
  /** The session time shown for a `met` row. */
  readonly atMs: number | null;
  /** The server evaluation the mark was made over; a different one replaces the mark ({@link evaluationKey}). */
  readonly baseline: string;
}

/** Identifies the server evaluation of a criterion, so that a change of it can be noticed. */
export function evaluationKey(evaluation: CriterionEvaluation): string {
  return [
    evaluation.state,
    String(evaluation.atMs),
    String(evaluation.evidenceSeq),
    String(evaluation.autoPending),
  ].join("|");
}

/** The evaluation with a local mark laid over it: a mark by hand, no evidence, nothing pending. */
function withLocalMark(
  evaluation: CriterionEvaluation,
  mark: LocalMark | undefined,
): CriterionEvaluation {
  return mark === undefined
    ? evaluation
    : {
        ...evaluation,
        state: mark.state,
        atMs: mark.state === "notDone" ? null : mark.atMs,
        source: mark.state === "notDone" ? null : "manual",
        evidenceSeq: null,
        autoPending: false,
      };
}

function rowsOf(
  checklist: Checklist,
  evaluations: readonly CriterionEvaluation[],
  context: RowContext,
  marks: ReadonlyMap<string, LocalMark>,
): ReadonlyMap<string, RowModel> {
  const evaluated = new Map(evaluations.map((evaluation) => [evaluation.criterionId, evaluation]));
  return new Map(
    checklist.items.flatMap((criterion) => {
      const evaluation = evaluated.get(criterion.id);
      return evaluation === undefined
        ? []
        : [
            [
              criterion.id,
              rowOf(context, criterion, withLocalMark(evaluation, marks.get(criterion.id))),
            ] as const,
          ];
    }),
  );
}

/**
 * Derives the selected checklist, its evaluation against the folded log, the rows and the notes.
 * `nowMs` is the ticking session time, used for a deadline that passed.
 *
 * @param client - The instructor client.
 * @param nowMs - The current session time.
 * @param marks - The marks the instructor has chosen that the server has not confirmed yet.
 * @returns The derived accessors.
 */
export function createChecklistData(
  client: InstructorSessionClient,
  nowMs: Accessor<number>,
  marks: Accessor<ReadonlyMap<string, LocalMark>> = () => new Map(),
): ChecklistData {
  const translator = useTranslator();
  const { t } = translator;
  const textLocale = useTextLocale();
  const services = useServices();
  const checklist = createMemo(() => {
    const id = client.sessionState()?.checklistId;
    return id === null || id === undefined ? undefined : scenarioChecklist(id);
  });
  const items = createMemo(() => foldTimeline(client.events()));
  const evaluations = createMemo((): readonly CriterionEvaluation[] => {
    const selected = checklist();
    return selected === undefined ? [] : evaluateChecklist(selected, items());
  });
  const categories = createMemo(() => {
    const selected = checklist();
    return selected === undefined ? [] : categoriesOf(selected, textLocale());
  });
  const runClock = createRunClock(client);
  const rows = createMemo((): ReadonlyMap<string, RowModel> => {
    const selected = checklist();
    if (selected === undefined) {
      return new Map();
    }
    return rowsOf(
      selected,
      evaluations(),
      {
        t,
        locale: textLocale(),
        startedAtMs: client.sessionState()?.run.startedAtMs ?? null,
        pauses: runClock().pauses,
        nowMs: nowMs(),
        devices: client.sessionState()?.devices ?? [],
        modelNameOf: modelNamer(translator, services.devices),
        itemsBySeq: itemsBySeq(items()),
      },
      marks(),
    );
  });
  const notes = createMemo(
    (): ReadonlyMap<string, string> =>
      new Map(foldCategoryNotes(client.events()).map((note) => [note.categoryId, note.text])),
  );
  return { checklist, categories, evaluations, rows, notes, items };
}
