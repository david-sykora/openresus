import type { CriterionEvaluation } from "@openresus/timeline";

import { timeWord } from "../checklist/evidence-text.js";

import type { CategoryModel } from "../checklist/checklist-categories.js";
import type { RowModel } from "../checklist/row-model.js";
import type { FormatContext } from "./formatter-support.js";

/** A part of the summary line; the not met part is drawn in the danger colour and says so in words. */
export interface SummaryPart {
  readonly text: string;
  readonly danger: boolean;
}

/** The summary line of a category card (DB-03). */
export interface CategorySummary {
  readonly parts: readonly SummaryPart[];
  /** The parts joined with " · ", the text a screen reader reads. */
  readonly text: string;
}

/** What {@link summarise} reads: the category, the rows and the evaluation of its criteria. */
export interface SummaryInput {
  readonly context: FormatContext;
  readonly category: CategoryModel;
  readonly rows: ReadonlyMap<string, RowModel>;
  readonly evaluations: readonly CriterionEvaluation[];
  /** The checklist is a scenario's: the line is the counts of the tasks, without names (DB-02). */
  readonly scenario?: boolean;
}

interface Evaluated {
  readonly name: string;
  readonly evaluation: CriterionEvaluation;
}

function evaluatedOf(input: SummaryInput): readonly Evaluated[] {
  return input.category.criteria.flatMap((criterion) => {
    const evaluation = input.evaluations.find((entry) => entry.criterionId === criterion.id);
    const row = input.rows.get(criterion.id);
    return evaluation === undefined || row === undefined ? [] : [{ name: row.name, evaluation }];
  });
}

/** The met item with the latest time: the most relevant evidence of the category. */
function latestMet(evaluated: readonly Evaluated[]): Evaluated | undefined {
  return evaluated
    .filter((entry) => entry.evaluation.state === "met" && entry.evaluation.atMs !== null)
    .reduce<Evaluated | undefined>(
      (latest, entry) =>
        latest === undefined || (entry.evaluation.atMs ?? 0) > (latest.evaluation.atMs ?? 0)
          ? entry
          : latest,
      undefined,
    );
}

function namesOf(evaluated: readonly Evaluated[], state: CriterionEvaluation["state"]): string[] {
  return evaluated.filter((entry) => entry.evaluation.state === state).map((entry) => entry.name);
}

/** "done 3 · late 1 · not met 0 · not done 2" without the parts that are 0 (DB-02). */
function scenarioSummary(input: SummaryInput, evaluated: readonly Evaluated[]): CategorySummary {
  const { t } = input.context;
  const states = evaluated.map((entry) => entry.evaluation);
  const met = states.filter((entry) => entry.state === "met").length;
  const late = states.filter((entry) => entry.late).length;
  const notMet = states.filter((entry) => entry.state === "notMet").length;
  const notDone = states.filter((entry) => entry.state === "notDone").length;
  const all: readonly SummaryPart[] = [
    {
      text: met === 0 ? "" : t("controlPanel.debriefing.summary.scenarioDone", { count: met }),
      danger: false,
    },
    {
      text: late === 0 ? "" : t("controlPanel.debriefing.summary.scenarioLate", { count: late }),
      danger: false,
    },
    {
      text:
        notMet === 0 ? "" : t("controlPanel.debriefing.summary.scenarioNotMet", { count: notMet }),
      danger: true,
    },
    {
      text:
        notDone === 0
          ? ""
          : t("controlPanel.debriefing.summary.scenarioNotDone", { count: notDone }),
      danger: false,
    },
  ];
  const parts = all.filter((part) => part.text !== "");
  return { parts, text: parts.map((part) => part.text).join(" · ") };
}

/**
 * The summary line of a category: how many items are done, not done (with their names) and not met
 * (with their names, in the danger colour), and the most relevant evidence time, the latest item
 * that was met ("done 2 · not done 1 (airway) · supraglottic airway 07:05").
 *
 * @param input - The category, its rows and the evaluation.
 * @returns The summary.
 */
export function summarise(input: SummaryInput): CategorySummary {
  const { t } = input.context;
  const evaluated = evaluatedOf(input);
  if (input.scenario === true) {
    return scenarioSummary(input, evaluated);
  }
  const met = namesOf(evaluated, "met");
  const notDone = namesOf(evaluated, "notDone");
  const notMet = namesOf(evaluated, "notMet");
  const latest = latestMet(evaluated);
  const parts: SummaryPart[] = [
    ...(met.length === 0
      ? []
      : [
          { text: t("controlPanel.debriefing.summary.done", { count: met.length }), danger: false },
        ]),
    ...(notDone.length === 0
      ? []
      : [
          {
            text: t("controlPanel.debriefing.summary.notDone", {
              count: notDone.length,
              items: notDone.join(", "),
            }),
            danger: false,
          },
        ]),
    ...(notMet.length === 0
      ? []
      : [
          {
            text: t("controlPanel.debriefing.summary.notMet", {
              count: notMet.length,
              items: notMet.join(", "),
            }),
            danger: true,
          },
        ]),
    ...(latest === undefined
      ? []
      : [
          {
            text: t("controlPanel.debriefing.summary.latest", {
              item: latest.name,
              time: timeWord(input.context, latest.evaluation.atMs ?? 0),
            }),
            danger: false,
          },
        ]),
  ];
  return { parts, text: parts.map((part) => part.text).join(" · ") };
}
