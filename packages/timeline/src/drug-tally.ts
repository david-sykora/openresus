import type { EventCatalogue } from "@openresus/protocol";

import type { DrugTallyRow, TimelineItem } from "./timeline-types.js";

/**
 * Counts the drugs given: for each drug item of the catalogue, the number of `recordEvent` items
 * that were not retracted and the effective time of the latest of them. A drug that was not given
 * has a count of 0 and no time. Items of other types, of items the catalogue does not know, and
 * retracted ones are not counted. A pure function of its arguments.
 *
 * @param items - The timeline, from `foldTimeline`.
 * @param catalogue - The event catalogue that says which items are drugs.
 * @returns One row per drug item, in the order of the catalogue.
 */
export function drugTally(
  items: readonly TimelineItem[],
  catalogue: EventCatalogue,
): readonly DrugTallyRow[] {
  return catalogue.items
    .filter((candidate) => candidate.category === "drug")
    .map((drug): DrugTallyRow => {
      const given = items.filter(
        (item) => !item.retracted && item.record?.catalogueItemId === drug.id,
      );
      return {
        catalogueItemId: drug.id,
        count: given.length,
        lastTimeMs: given.reduce<number | null>(
          (latest, item) => (latest === null || item.timeMs > latest ? item.timeMs : latest),
          null,
        ),
      };
    });
}
