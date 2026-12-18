import type { EventLogEntry } from "@openresus/protocol";

import type { CategoryNote } from "./timeline-types.js";

function bySeq(left: EventLogEntry, right: EventLogEntry): number {
  return left.seq - right.seq;
}

function byCategoryId(left: CategoryNote, right: CategoryNote): number {
  if (left.categoryId === right.categoryId) {
    return 0;
  }
  return left.categoryId < right.categoryId ? -1 : 1;
}

/** The `seq` of the latest `selectChecklist` entry; `-1` when the log has none. */
function selectionBarrier(entries: readonly EventLogEntry[]): number {
  return entries.reduce(
    (barrier, entry) => (entry.type === "selectChecklist" ? Math.max(barrier, entry.seq) : barrier),
    -1,
  );
}

/**
 * Folds the `setCategoryNote` entries to the latest text of each category. An empty text clears
 * the note, so a category with no text is not in the result. Only the notes logged after the
 * latest `selectChecklist` entry count (FD-05): a note of a list selected before stays in the
 * log (it is append-only) and is ignored. Independent of the order the entries arrive in; reads
 * no clock.
 *
 * @param entries - Entries of one session's event log, in any order, with distinct `seq`.
 * @returns The notes, ordered by category id.
 */
export function foldCategoryNotes(entries: readonly EventLogEntry[]): readonly CategoryNote[] {
  const notes = new Map<string, CategoryNote>();
  const barrier = selectionBarrier(entries);
  for (const entry of [...entries].sort(bySeq)) {
    if (entry.type !== "setCategoryNote" || entry.seq <= barrier) {
      continue;
    }
    const { categoryId, text } = entry.payload;
    if (text === "") {
      notes.delete(categoryId);
    } else {
      notes.set(categoryId, { categoryId, text, seq: entry.seq });
    }
  }
  return [...notes.values()].sort(byCategoryId);
}
