import {
  createContext,
  createEffect,
  createMemo,
  createSignal,
  untrack,
  useContext,
} from "solid-js";

import type { PartialNumericVitals, Vitals } from "@openresus/protocol";

import { readDeskMode, writeDeskMode } from "../shell/desk-mode.js";
import {
  NO_DRAFTS,
  applyDraftPatch,
  discardReason,
  draftCount,
  withoutSent,
} from "./draft-model.js";

import type { KeyValueStore } from "../../services/app-services.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { DeskMode } from "../shell/desk-mode.js";
import type { DiscardReason, DraftWatch, VitalDrafts } from "./draft-model.js";
import type { Accessor } from "solid-js";

/**
 * The mode of the mixing desk and its unsent changes, kept for the whole run screen (MX-53..MX-57):
 * they outlive the view that shows the desk and live in memory only, so a reload loses them.
 */
export interface DeskDrafts {
  /** How a change of a numeric vital goes out: at once, or as a draft (MX-53). */
  readonly mode: Accessor<DeskMode>;
  /** Chooses the mode and keeps the choice in this browser; the drafts are not touched. */
  readonly setMode: (mode: DeskMode) => void;
  /** The unsent changes in the units of the protocol. */
  readonly drafts: Accessor<VitalDrafts>;
  /** The number of changed channels (MX-56). */
  readonly count: Accessor<number>;
  /** Whether any draft exists. */
  readonly any: Accessor<boolean>;
  /** Adds a change as a draft: it replaces an earlier draft of the same vital (MX-54). */
  readonly change: (patch: PartialNumericVitals, vitals: Vitals) => void;
  /** Removes every draft. */
  readonly discard: () => void;
  /** Removes the drafts that were sent and are still as they were sent (MX-56). */
  readonly settle: (sent: VitalDrafts) => void;
}

/** What {@link createDeskDrafts} reads and reports to. */
export interface DeskDraftsOptions {
  readonly client: InstructorSessionClient;
  /** The browser's local store, for the mode. */
  readonly store: KeyValueStore;
  /** Called after the drafts were discarded because the run changed under them (MX-57). */
  readonly onDiscarded: (reason: DiscardReason) => void;
}

/**
 * What the discard of the drafts compares (MX-57). Each part is a memo, so the watch changes only when
 * a phase, a rhythm or the run phase changes, not with every snapshot.
 */
function createWatch(client: InstructorSessionClient): Accessor<DraftWatch> {
  const phaseId = createMemo(() => client.scenarioProgress()?.current.id);
  const rhythmId = createMemo(() => client.snapshot()?.rhythm.id);
  const runPhase = createMemo(() => client.sessionState()?.run.phase);
  return (): DraftWatch => ({ phaseId: phaseId(), rhythmId: rhythmId(), runPhase: runPhase() });
}

/**
 * Creates the mode and the drafts of a run screen. The drafts are discarded, and `onDiscarded` told
 * why, when the current phase of `scenario:progress` changes, when the rhythm of the snapshot
 * changes and when the run becomes `ended` (MX-57); a lost connection keeps them.
 *
 * @param options - The client, the store and the notice.
 */
export function createDeskDrafts(options: DeskDraftsOptions): DeskDrafts {
  const [mode, setModeSignal] = createSignal<DeskMode>(readDeskMode(options.store));
  const [drafts, setDrafts] = createSignal<VitalDrafts>(NO_DRAFTS);
  const count = (): number => draftCount(drafts());
  const discard = (): void => {
    setDrafts(NO_DRAFTS);
  };
  const watch = createWatch(options.client);
  createEffect((before: DraftWatch | undefined): DraftWatch => {
    const now = watch();
    const reason = before === undefined ? undefined : discardReason(before, now);
    if (reason !== undefined && untrack(count) > 0) {
      discard();
      options.onDiscarded(reason);
    }
    return now;
  }, undefined);
  return {
    mode,
    setMode: (next: DeskMode): void => {
      setModeSignal(next);
      writeDeskMode(options.store, next);
    },
    drafts,
    count,
    any: (): boolean => count() > 0,
    change: (patch: PartialNumericVitals, vitals: Vitals): void => {
      setDrafts(applyDraftPatch(drafts(), patch, vitals));
    },
    discard,
    settle: (sent: VitalDrafts): void => {
      setDrafts(withoutSent(drafts(), sent));
    },
  };
}

/** A desk without a run screen around it: always "Immediate", nothing is ever drafted. */
export const NO_DESK_DRAFTS: DeskDrafts = {
  mode: (): DeskMode => "now",
  setMode: (): void => undefined,
  drafts: (): VitalDrafts => NO_DRAFTS,
  count: (): number => 0,
  any: (): boolean => false,
  change: (): void => undefined,
  discard: (): void => undefined,
  settle: (): void => undefined,
};

/** The mode and the drafts of the nearest run screen. */
export const DeskDraftsContext = createContext<DeskDrafts>(NO_DESK_DRAFTS);

/** Returns the mode and the drafts of the nearest run screen; "Immediate" without drafts outside it. */
export function useDeskDrafts(): DeskDrafts {
  return useContext(DeskDraftsContext);
}
