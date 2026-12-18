import type { EventLogEntry, EventLogEntryType } from "@openresus/protocol";

import { CORRECTION_ENTRY_TYPES, entryTimeMs, recordOf, sourceOf } from "./entry-fields.js";

import type {
  FoldTimelineOptions,
  TimelineAnnotation,
  TimelineItem,
  TimelineRevision,
} from "./timeline-types.js";

/** An entry of one type. */
interface TypedEntry<TType extends EventLogEntryType> {
  readonly type: TType;
}

type EntryOfType<TType extends EventLogEntryType> = Extract<EventLogEntry, TypedEntry<TType>>;

/** The types of entry a `retractEvent` can take back. */
const RETRACTABLE_TYPES: ReadonlySet<EventLogEntryType> = new Set<EventLogEntryType>([
  "recordEvent",
  "markCriterion",
]);

function bySeq(left: EventLogEntry, right: EventLogEntry): number {
  return left.seq - right.seq;
}

function byTimeThenSeq(left: TimelineItem, right: TimelineItem): number {
  const byTime = left.timeMs - right.timeMs;
  return byTime === 0 ? left.seq - right.seq : byTime;
}

/**
 * An item while the log is folded. Its lists belong to the fold alone, so a correction adds to them
 * in place instead of copying them: many comments of one entry cost linear, not quadratic, time.
 */
interface FoldingItem extends TimelineItem {
  readonly history: TimelineRevision[];
  readonly annotations: TimelineAnnotation[];
}

function itemOf(entry: EventLogEntry): FoldingItem {
  return {
    seq: entry.seq,
    source: sourceOf(entry),
    recordedAtMs: entry.sessionTimeMs,
    timeMs: entryTimeMs(entry),
    record: recordOf(entry),
    edited: false,
    history: [],
    retracted: false,
    annotations: [],
    entry,
  };
}

/** The item a correction at `seq` can concern: an earlier one, never the correction itself. */
function targetOf(
  items: ReadonlyMap<number, FoldingItem>,
  correctionSeq: number,
  targetSeq: number,
): FoldingItem | undefined {
  return targetSeq < correctionSeq ? items.get(targetSeq) : undefined;
}

function amend(item: FoldingItem, amendment: EntryOfType<"amendEvent">): FoldingItem {
  if (item.record === null) {
    return item;
  }
  const { occurredAtMs, doseText, text } = amendment.payload;
  item.history.push({ replacedBySeq: amendment.seq, timeMs: item.timeMs, record: item.record });
  return {
    ...item,
    timeMs: occurredAtMs ?? item.timeMs,
    record: {
      ...item.record,
      doseText: doseText ?? item.record.doseText,
      text: text ?? item.record.text,
    },
    edited: true,
  };
}

function annotate(item: FoldingItem, annotation: EntryOfType<"annotateEvent">): void {
  item.annotations.push({
    seq: annotation.seq,
    sessionTimeMs: annotation.sessionTimeMs,
    text: annotation.payload.text,
  });
}

/** Applies a correction to the item it concerns; a correction with no valid target changes nothing. */
function applyCorrection(items: Map<number, FoldingItem>, entry: EventLogEntry): void {
  if (
    entry.type !== "amendEvent" &&
    entry.type !== "retractEvent" &&
    entry.type !== "annotateEvent"
  ) {
    return;
  }
  const target = targetOf(items, entry.seq, entry.payload.targetSeq);
  if (target === undefined) {
    return;
  }
  if (entry.type === "amendEvent" && target.entry.type === "recordEvent") {
    items.set(target.seq, amend(target, entry));
  } else if (entry.type === "retractEvent" && RETRACTABLE_TYPES.has(target.entry.type)) {
    items.set(target.seq, { ...target, retracted: true });
  } else if (entry.type === "annotateEvent") {
    annotate(target, entry);
  }
}

/**
 * Folds the event log into the timeline of a run. The entries are first put in `seq` order, so the
 * result does not depend on the order they arrive in. A pure function: it reads no clock.
 *
 * - The effective time is `occurredAtMs ?? atMs ?? sessionTimeMs`, replaced by the time of an
 *   amendment.
 * - An amendment (`amendEvent`) of a `recordEvent` changes its values; the item is `edited` and
 *   keeps the earlier values in `history`. Later amendments win, field by field.
 * - A retraction marks the item `retracted`; the item stays in the result.
 * - An annotation is added to the item it concerns, also to an automatic one.
 * - A correction whose target is missing, later than the correction or of a type the correction
 *   cannot concern is ignored; the server refuses such a command, so a log has none.
 * - The corrections themselves are not items. Order of the items: effective time, then `seq`.
 *
 * @param entries - Entries of one session's event log, in any order, with distinct `seq`.
 * @param options - Which entry types to return.
 * @returns The items of the timeline.
 */
export function foldTimeline(
  entries: readonly EventLogEntry[],
  options: FoldTimelineOptions = {},
): readonly TimelineItem[] {
  const items = new Map<number, FoldingItem>();
  for (const entry of [...entries].sort(bySeq)) {
    if (CORRECTION_ENTRY_TYPES.has(entry.type)) {
      applyCorrection(items, entry);
    } else {
      items.set(entry.seq, itemOf(entry));
    }
  }
  const { entryTypes } = options;
  return [...items.values()]
    .filter((item) => entryTypes === undefined || entryTypes.has(item.entry.type))
    .sort(byTimeThenSeq);
}
