import { ChecklistCategoryIdSchema } from "@openresus/protocol";
import type {
  Checklist,
  ChecklistCategoryId,
  ChecklistItem,
  ScenarioProgress,
} from "@openresus/protocol";

import type { RowModel } from "../checklist/row-model.js";

/** The role of a card of the panel "Tasks". */
export type CardKind = "current" | "past" | "extra";

/** One card of the view: a phase or a group of extra tasks and the tasks of its category. */
export interface PhaseCardModel {
  /** The id of the phase or of the group, which is also its category in the checklist. */
  readonly id: string;
  /** The category of the checklist, which is also the id of the note of the card. */
  readonly categoryId: ChecklistCategoryId;
  /** The number of a phase, or the first letter of the title of a group (the 36 px box). */
  readonly letter: string;
  readonly title: string;
  readonly kind: CardKind;
  readonly criteria: readonly ChecklistItem[];
}

/** The cards of the view in the order they are shown. */
export interface ViewCards {
  readonly current: PhaseCardModel;
  /** The phases that have passed, in the order of the scenario. */
  readonly past: readonly PhaseCardModel[];
  /** The groups of extra tasks. */
  readonly extra: readonly PhaseCardModel[];
}

/** The first letter of a title, in capitals. */
function initialOf(title: string): string {
  return Array.from(title.trim().toLocaleUpperCase("cs")).at(0) ?? "";
}

function cardOf(
  checklist: Checklist | undefined,
  card: Pick<PhaseCardModel, "id" | "letter" | "title" | "kind">,
): PhaseCardModel {
  return {
    ...card,
    categoryId: ChecklistCategoryIdSchema.parse(card.id),
    criteria: checklist?.items.filter((item) => item.category === card.id) ?? [],
  };
}

/**
 * The cards of the panel "Tasks" (SV-01): the current phase first, then the past phases, then the
 * extra groups. A phase without tasks still has its card, so the head and the transitions show. A
 * phase of the progress whose category the checklist does not have gets no tasks and no note.
 *
 * @param view - `scenario:progress`.
 * @param checklist - The checklist compiled from the scenario; `undefined` for a scenario this build
 *   does not have (the cards then have no tasks).
 */
export function viewCardsOf(view: ScenarioProgress, checklist: Checklist | undefined): ViewCards {
  const phases = view.phases.map((phase) =>
    cardOf(checklist, {
      id: phase.id,
      letter: String(phase.index + 1),
      title: phase.title,
      kind: phase.state === "current" ? "current" : "past",
    }),
  );
  const states = new Map<string, string>(view.phases.map((phase) => [phase.id, phase.state]));
  const current = view.current;
  return {
    current: cardOf(checklist, {
      id: current.id,
      letter: String((view.phases.find((phase) => phase.state === "current")?.index ?? 0) + 1),
      title: current.title,
      kind: "current",
    }),
    past: phases.filter((card) => states.get(card.id) === "past"),
    extra: view.extraCategories.map((group) =>
      cardOf(checklist, {
        id: group.id,
        letter: initialOf(group.title),
        title: group.title,
        kind: "extra",
      }),
    ),
  };
}

/** How many tasks of a card are met, and how many it has. */
export interface CardCounts {
  readonly met: number;
  readonly total: number;
}

/**
 * The counts of a card from the rows (which include a state the instructor has just chosen).
 *
 * @param card - The card.
 * @param rows - The rows by criterion id.
 */
export function cardCountsOf(
  card: PhaseCardModel,
  rows: ReadonlyMap<string, RowModel>,
): CardCounts {
  return {
    met: card.criteria.filter((criterion) => rows.get(criterion.id)?.state === "met").length,
    total: card.criteria.length,
  };
}

/**
 * The tasks a past card shows: only those not met or met late; the tasks met on time are hidden
 * until "Show all" (SV-01). Every other card shows all of its tasks.
 *
 * @param card - The card.
 * @param rows - The rows by criterion id.
 * @param showAll - The instructor asked for all tasks.
 */
export function visibleCriteria(
  card: PhaseCardModel,
  rows: ReadonlyMap<string, RowModel>,
  showAll: boolean,
): readonly ChecklistItem[] {
  if (card.kind !== "past" || showAll) {
    return card.criteria;
  }
  return card.criteria.filter((criterion) => {
    const row = rows.get(criterion.id);
    return row?.state !== "met" || row.late !== undefined;
  });
}
