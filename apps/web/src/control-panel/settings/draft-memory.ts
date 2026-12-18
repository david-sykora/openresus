import { createContext, useContext } from "solid-js";

import type { JsonValue } from "./json-value.js";

/** An unsaved draft of the settings editor, kept while the editor is not on screen (ST-05). */
export interface RememberedDraft {
  /** The profile the draft edits. */
  readonly profileId: string;
  /** The profile with the instructor's changes. */
  readonly draft: JsonValue;
}

/**
 * Keeps the unsaved drafts of each device instance across a change of layout, which mounts the
 * settings editor again (the window dropping below `--split`, a tablet turned to portrait). Two editors
 * can edit the same instance, so each draft belongs to the editor that wrote it (its `owner`); a
 * draft can be taken over only after its editor is gone (`release`).
 */
export interface DraftMemory {
  /** The latest draft of a device instance whose editor is gone, if any; nothing changes. */
  readonly peek: (deviceInstanceId: string) => RememberedDraft | undefined;
  /**
   * Gives the latest draft of a device instance whose editor is gone to an editor that starts.
   *
   * @returns The draft, if any.
   */
  readonly adopt: (deviceInstanceId: string, owner: symbol) => RememberedDraft | undefined;
  /** Keeps the draft of one editor; `undefined` forgets only that editor's draft. */
  readonly remember: (
    deviceInstanceId: string,
    owner: symbol,
    entry: RememberedDraft | undefined,
  ) => void;
  /** The editor is gone: its draft, if any, can be taken over by the next editor of the instance. */
  readonly release: (owner: symbol) => void;
}

/** A draft with the editor that wrote it. */
interface StoredDraft {
  readonly deviceInstanceId: string;
  readonly entry: RememberedDraft;
  /** The editor that wrote it is gone. */
  readonly released: boolean;
}

/** The newest draft of an editor that is gone. */
interface ReleasedDraft {
  readonly owner: symbol;
  readonly draft: StoredDraft;
}

/** Creates the memory of one run screen. */
export function createDraftMemory(): DraftMemory {
  // Insertion order is the order of the latest write of each editor.
  const stored = new Map<symbol, StoredDraft>();
  const latestReleased = (deviceInstanceId: string): ReleasedDraft | undefined => {
    const found = [...stored]
      .reverse()
      .find(([, draft]) => draft.released && draft.deviceInstanceId === deviceInstanceId);
    return found === undefined ? undefined : { owner: found[0], draft: found[1] };
  };
  const remember: DraftMemory["remember"] = (deviceInstanceId, owner, entry) => {
    stored.delete(owner);
    if (entry !== undefined) {
      stored.set(owner, { deviceInstanceId, entry, released: false });
    }
  };
  return {
    peek: (deviceInstanceId): RememberedDraft | undefined =>
      latestReleased(deviceInstanceId)?.draft.entry,
    adopt: (deviceInstanceId, owner): RememberedDraft | undefined => {
      const found = latestReleased(deviceInstanceId);
      if (found !== undefined) {
        stored.delete(found.owner);
        remember(deviceInstanceId, owner, found.draft.entry);
      }
      return found?.draft.entry;
    },
    remember,
    release: (owner): void => {
      const draft = stored.get(owner);
      if (draft !== undefined) {
        stored.set(owner, { ...draft, released: true });
      }
    },
  };
}

/** A memory that keeps nothing, for an editor shown outside the run screen. */
export const NO_DRAFT_MEMORY: DraftMemory = {
  peek: (): undefined => undefined,
  adopt: (): undefined => undefined,
  remember: (): void => undefined,
  release: (): void => undefined,
};

/** The draft memory of the nearest run screen. */
export const DraftMemoryContext = createContext<DraftMemory>(NO_DRAFT_MEMORY);

/** Returns the draft memory of the nearest run screen. */
export function useDraftMemory(): DraftMemory {
  return useContext(DraftMemoryContext);
}
