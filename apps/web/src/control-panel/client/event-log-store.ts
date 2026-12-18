import { createSignal } from "solid-js";

import type { EventLogEntry } from "@openresus/protocol";

import type { Accessor } from "solid-js";

/** Whether the log is complete: `loading` until the first read of the history ends. */
export type EventHistoryState = "loading" | "ready" | "failed";

/** The event log of one session, merged by `seq`. */
export interface EventLogStore {
  /** Entries in increasing `seq` order, without duplicates. */
  readonly entries: Accessor<readonly EventLogEntry[]>;
  /** Whether the history was read: `ready` after a read, `failed` when the first read could not be done. */
  readonly history: Accessor<EventHistoryState>;
  /** Merges the entries of a read of the history and marks the log `ready`. */
  loaded(entries: readonly EventLogEntry[]): void;
  /** A read of the history failed; the state is `failed` only when no read has succeeded yet. */
  readFailed(): void;
  /** The highest `seq` kept, or 0 when the log is empty. */
  lastSeq(): number;
  /**
   * Adds entries. A `seq` that is already kept is ignored, so a page that
   * overlaps the live stream does not duplicate or replace it.
   */
  merge(incoming: readonly EventLogEntry[]): void;
}

function bySeq(left: EventLogEntry, right: EventLogEntry): number {
  return left.seq - right.seq;
}

function merged(
  current: readonly EventLogEntry[],
  incoming: readonly EventLogEntry[],
): readonly EventLogEntry[] {
  const bySequence = new Map<number, EventLogEntry>();
  for (const entry of current) {
    bySequence.set(entry.seq, entry);
  }
  for (const entry of incoming) {
    if (!bySequence.has(entry.seq)) {
      bySequence.set(entry.seq, entry);
    }
  }
  return [...bySequence.values()].sort(bySeq);
}

/** Creates an empty event log. */
export function createEventLogStore(): EventLogStore {
  const [entries, setEntries] = createSignal<readonly EventLogEntry[]>([]);
  const [history, setHistory] = createSignal<EventHistoryState>("loading");
  const merge = (incoming: readonly EventLogEntry[]): void => {
    if (incoming.length > 0) {
      setEntries((current) => merged(current, incoming));
    }
  };
  return {
    entries,
    history,
    loaded(incoming: readonly EventLogEntry[]): void {
      merge(incoming);
      setHistory("ready");
    },
    readFailed(): void {
      setHistory((state) => (state === "loading" ? "failed" : state));
    },
    lastSeq(): number {
      const kept = entries();
      const last = kept[kept.length - 1];
      return last === undefined ? 0 : last.seq;
    },
    merge,
  };
}
