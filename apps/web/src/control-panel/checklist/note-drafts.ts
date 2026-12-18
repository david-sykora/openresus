import { createContext, useContext } from "solid-js";

/**
 * Keeps the unsaved text of category notes across a change of layout, which mounts the panel "Tasks"
 * again (the window dropping below `--split`, a tablet turned to portrait). A draft belongs to one
 * category of one checklist, so it can never be applied to another.
 */
export interface NoteDraftMemory {
  /** The draft of a category, if any. */
  readonly get: (checklistId: string, categoryId: string) => string | undefined;
  /** Keeps the draft of a category; `undefined` forgets it. */
  readonly set: (checklistId: string, categoryId: string, text: string | undefined) => void;
  /** The category ids that have a draft in a checklist. */
  readonly categoriesOf: (checklistId: string) => readonly string[];
  /** Forgets every draft of a checklist. */
  readonly clear: (checklistId: string) => void;
}

function keyOf(checklistId: string, categoryId: string): string {
  return JSON.stringify([checklistId, categoryId]);
}

/** Creates the memory of one run screen. */
export function createNoteDraftMemory(): NoteDraftMemory {
  const drafts = new Map<string, string>();
  const checklists = new Map<string, Set<string>>();
  return {
    get: (checklistId, categoryId): string | undefined =>
      drafts.get(keyOf(checklistId, categoryId)),
    set: (checklistId, categoryId, text): void => {
      const known = checklists.get(checklistId) ?? new Set<string>();
      if (text === undefined) {
        drafts.delete(keyOf(checklistId, categoryId));
        known.delete(categoryId);
      } else {
        drafts.set(keyOf(checklistId, categoryId), text);
        known.add(categoryId);
      }
      checklists.set(checklistId, known);
    },
    categoriesOf: (checklistId): readonly string[] => [...(checklists.get(checklistId) ?? [])],
    clear: (checklistId): void => {
      for (const categoryId of checklists.get(checklistId) ?? []) {
        drafts.delete(keyOf(checklistId, categoryId));
      }
      checklists.delete(checklistId);
    },
  };
}

/** A memory that keeps nothing, for a tab shown outside the run screen. */
export const NO_NOTE_DRAFTS: NoteDraftMemory = {
  get: (): undefined => undefined,
  set: (): void => undefined,
  categoriesOf: (): readonly string[] => [],
  clear: (): void => undefined,
};

/** The note draft memory of the nearest run screen. */
export const NoteDraftMemoryContext = createContext<NoteDraftMemory>(NO_NOTE_DRAFTS);

/** Returns the note draft memory of the nearest run screen. */
export function useNoteDrafts(): NoteDraftMemory {
  return useContext(NoteDraftMemoryContext);
}
