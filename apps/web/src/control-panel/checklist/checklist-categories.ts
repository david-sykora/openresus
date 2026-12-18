import { resolveLocalizedText } from "@openresus/protocol";
import type {
  Checklist,
  ChecklistCategory,
  ChecklistCategoryId,
  ChecklistItem,
  TextLocale,
} from "@openresus/protocol";

import { isScenarioChecklistId, scenarioPhaseIds } from "./scenario-checklist.js";

/** One category card: its letter and name and the criteria of the checklist in it, in checklist order. */
export interface CategoryModel {
  /** The category id of the checklist (the id of `setCategoryNote`). */
  readonly id: ChecklistCategoryId;
  /**
   * For a scenario the number of the phase or the first letter of the title of a group of extra
   * tasks; empty for any other checklist.
   */
  readonly letter: string;
  readonly name: string;
  readonly criteria: readonly ChecklistItem[];
}

/** The mark of the card of a scenario's category: the number of a phase, the initial of an extra group. */
function scenarioLetter(
  category: ChecklistCategory,
  phaseIds: readonly string[],
  locale: TextLocale,
): string {
  const phase = phaseIds.indexOf(category.id);
  return phase >= 0
    ? String(phase + 1)
    : (Array.from(resolveLocalizedText(category.label, locale).trim().toLocaleUpperCase(locale)).at(
        0,
      ) ?? "");
}

function categoryOf(
  checklist: Checklist,
  category: ChecklistCategory,
  locale: TextLocale,
): CategoryModel {
  const letter = isScenarioChecklistId(checklist.id)
    ? scenarioLetter(category, scenarioPhaseIds(checklist.id), locale)
    : "";
  return {
    id: category.id,
    letter,
    name: resolveLocalizedText(category.label, locale),
    criteria: checklist.items.filter((item) => item.category === category.id),
  };
}

/**
 * The categories of a checklist in the order of the checklist. A category without a
 * criterion has no card. A category shows its label in the language of the viewer.
 *
 * @param checklist - The selected checklist.
 * @param locale - The language of the viewer.
 * @returns The categories that have criteria.
 */
export function categoriesOf(checklist: Checklist, locale: TextLocale): readonly CategoryModel[] {
  return checklist.categories
    .map((category) => categoryOf(checklist, category, locale))
    .filter((category) => category.criteria.length > 0);
}
