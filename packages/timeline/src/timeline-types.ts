import type {
  CatalogueItemId,
  DeviceInstanceId,
  EventLogEntry,
  EventLogEntryType,
  EventRoute,
} from "@openresus/protocol";

/** The entry came from a device; the instance is `null` when the entry names none. */
export interface DeviceTimelineSource {
  readonly kind: "device";
  readonly deviceInstanceId: DeviceInstanceId | null;
}

/** The entry is a command of the instructor that changed the simulation or the run. */
export interface InstructorTimelineSource {
  readonly kind: "instructor";
}

/** The entry is something the instructor wrote by hand with `recordEvent`. */
export interface EntryTimelineSource {
  readonly kind: "entry";
}

/** The entry was written by the server itself. */
export interface ServerTimelineSource {
  readonly kind: "server";
}

/** Where a timeline item comes from. */
export type TimelineSource =
  DeviceTimelineSource | InstructorTimelineSource | EntryTimelineSource | ServerTimelineSource;

/** The values of a `recordEvent` as they stand after the amendments; `null` for a field not given. */
export interface TimelineRecord {
  readonly catalogueItemId: CatalogueItemId | null;
  readonly doseText: string | null;
  readonly route: EventRoute | null;
  readonly text: string | null;
}

/** The values an item had until an amendment replaced them. */
export interface TimelineRevision {
  /** `seq` of the `amendEvent` entry that replaced these values. */
  readonly replacedBySeq: number;
  /** The effective time before the amendment. */
  readonly timeMs: number;
  /** The values before the amendment. */
  readonly record: TimelineRecord;
}

/** A comment on an item, from an `annotateEvent` entry. */
export interface TimelineAnnotation {
  /** `seq` of the `annotateEvent` entry. */
  readonly seq: number;
  /** Session time the comment was written at. */
  readonly sessionTimeMs: number;
  /** The comment. */
  readonly text: string;
}

/** One line of the timeline: an entry of the event log with the corrections folded in. */
export interface TimelineItem {
  /** `seq` of the entry; the key of the item. */
  readonly seq: number;
  /** Where the entry comes from. */
  readonly source: TimelineSource;
  /** Session time the entry was written at. */
  readonly recordedAtMs: number;
  /** The effective time: the corrected or stated time of the event, else the time it was written at. */
  readonly timeMs: number;
  /** The values of a `recordEvent` with the amendments applied; `null` for any other entry. */
  readonly record: TimelineRecord | null;
  /** `true` when an amendment changed the entry. */
  readonly edited: boolean;
  /** The earlier values, oldest first; empty unless `edited`. */
  readonly history: readonly TimelineRevision[];
  /** `true` when a `retractEvent` took the entry back; it stays in the result. */
  readonly retracted: boolean;
  /** The comments on the entry, in the order they were written. */
  readonly annotations: readonly TimelineAnnotation[];
  /** The entry as it is stored; never changed by a correction. */
  readonly entry: EventLogEntry;
}

/** Options of `foldTimeline`. */
export interface FoldTimelineOptions {
  /** Only items of these entry types are returned; every type that is not a correction by default. */
  readonly entryTypes?: ReadonlySet<EventLogEntryType>;
}

/** A debrief note of one checklist category. */
export interface CategoryNote {
  /** The category of the checklist. */
  readonly categoryId: string;
  /** The latest note, never empty. */
  readonly text: string;
  /** `seq` of the entry that set it. */
  readonly seq: number;
}

/** How often a drug was given. */
export interface DrugTallyRow {
  /** The drug item of the catalogue. */
  readonly catalogueItemId: CatalogueItemId;
  /** The number of entries that were not retracted. */
  readonly count: number;
  /** The effective time of the latest of them, `null` when there is none. */
  readonly lastTimeMs: number | null;
}
