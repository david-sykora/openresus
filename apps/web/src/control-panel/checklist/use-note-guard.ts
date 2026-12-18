import { createSignal } from "solid-js";

import type { LeaveInterceptor } from "../shell/navigation-guard.js";
import type { NoteDraftMemory } from "./note-drafts.js";
import type { Accessor } from "solid-js";

/** What {@link createNoteGuard} needs. */
export interface NoteGuardInput {
  readonly checklistId: string;
  readonly memory: NoteDraftMemory;
  /** The saved notes by category; a draft equal to its saved note is not an unsaved change. */
  readonly saved: Accessor<ReadonlyMap<string, string>>;
}

/** Asks before a navigation throws away an unsaved category note. */
export interface NoteGuard {
  /** Registered with the navigation guard of the run screen. */
  readonly intercept: LeaveInterceptor;
  /** Whether the question is open. */
  readonly asking: Accessor<boolean>;
  /** "Keep editing": the question closes, the navigation does not happen. */
  readonly keep: () => void;
  /** "Discard": the drafts of the checklist are forgotten and the navigation goes on. */
  readonly discard: () => void;
}

/**
 * Creates the guard of the notes of one checklist. It takes a navigation over while a category has
 * an unsaved note of this checklist; the note of another checklist, or one equal to the saved text,
 * is not asked about.
 */
export function createNoteGuard(input: NoteGuardInput): NoteGuard {
  const [pending, setPending] = createSignal<(() => void) | undefined>(undefined);
  const dirty = (): boolean =>
    input.memory.categoriesOf(input.checklistId).some((categoryId) => {
      const draft = input.memory.get(input.checklistId, categoryId);
      return draft !== undefined && draft !== (input.saved().get(categoryId) ?? "");
    });
  return {
    intercept: (proceed): boolean => {
      if (!dirty()) {
        return false;
      }
      setPending(() => proceed);
      return true;
    },
    asking: () => pending() !== undefined,
    keep: (): void => {
      setPending(undefined);
    },
    discard: (): void => {
      const proceed = pending();
      input.memory.clear(input.checklistId);
      setPending(undefined);
      proceed?.();
    },
  };
}
