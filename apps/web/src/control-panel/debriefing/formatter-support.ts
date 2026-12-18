import type { Translator } from "@openresus/i18n";
import { kebabToCamel } from "@openresus/protocol";
import type {
  Checklist,
  DeviceId,
  DeviceInstanceId,
  EventLogEntry,
  EventLogEntryType,
  NibpFailureKind,
} from "@openresus/protocol";
import type { TimelineItem } from "@openresus/timeline";

import { presetName } from "../patient/catalogue-labels.js";
import { rhythmName } from "../shell/message-keys.js";

import type { EvidenceContext } from "../checklist/evidence-text.js";

/** Translates one key. */
export type Translate = Translator["t"];

/**
 * What the one-line text of an entry needs: the translator, the run start and the devices, and
 * for an entry that names a shock by its `seq`, the number of that shock.
 */
export interface FormatContext extends EvidenceContext {
  /**
   * The number of the shock that was logged at a `seq` (the number the device counted); absent
   * where the context does not know the shocks.
   */
  readonly shockNumberOf?: (shockSeq: number) => number | undefined;
  /**
   * The model of each device instance the page knows (CC-14): the devices of the session and
   * every instance seen in a status or conditions envelope. An instance that is not in the map
   * (after a reload, a removed device) has no model in the run record.
   */
  readonly deviceModels?: ReadonlyMap<DeviceInstanceId, DeviceId>;
  /** The checklist of the session, to name the task a mark is about (the tasks of a scenario). */
  readonly checklist?: Checklist | undefined;
}

/** The text of one entry as one line (DB-04). */
export type EntryFormatter = (context: FormatContext, item: TimelineItem) => string;

/** The entry types that are corrections or notes of a category: they are folded away, never rows. */
export type FoldedAwayType = "amendEvent" | "retractEvent" | "annotateEvent" | "setCategoryNote";

/** The entry types that are rows of the chronological list, and so need a formatter. */
export type RowEntryType = Exclude<EventLogEntryType, FoldedAwayType>;

/** Anything with an entry type. */
interface TypedEntry<TType extends EventLogEntryType> {
  readonly type: TType;
}

/** An entry of one type. */
export type EntryOf<TType extends EventLogEntryType> = Extract<EventLogEntry, TypedEntry<TType>>;

/** Formats an entry of the type it was made for. */
export type TypedFormat<TType extends EventLogEntryType> = (
  context: FormatContext,
  entry: EntryOf<TType>,
  item: TimelineItem,
) => string;

function isEntryOf<TType extends EventLogEntryType>(
  entry: EventLogEntry,
  type: TType,
): entry is EntryOf<TType> {
  return entry.type === type;
}

/**
 * Makes the formatter of one entry type. An entry of another type gets its type name, so a wrong
 * registration is visible instead of throwing.
 *
 * @param type - The entry type.
 * @param format - Formats an entry of that type.
 * @returns The formatter.
 */
export function formatter<TType extends EventLogEntryType>(
  type: TType,
  format: TypedFormat<TType>,
): EntryFormatter {
  return (context, item) =>
    isEntryOf(item.entry, type) ? format(context, item.entry, item) : type;
}

/** The name of a NIBP failure kind (L15-NBP-006). */
export function nibpFailureText(t: Translate, kind: NibpFailureKind): string {
  switch (kind) {
    case "weakPulse":
      return t("controlPanel.debriefing.entry.nibpFailureWeakPulse");
    case "motion":
      return t("controlPanel.debriefing.entry.nibpFailureMotion");
    case "timeOut":
      return t("controlPanel.debriefing.entry.nibpFailureTimeOut");
    case "overpressure":
      return t("controlPanel.debriefing.entry.nibpFailureOverpressure");
    case "airLeak":
      return t("controlPanel.debriefing.entry.nibpFailureAirLeak");
    default: {
      const unexpected: never = kind;
      return unexpected;
    }
  }
}

/** The name of a rhythm of the catalogue; its id when the panel has no text. */
export function rhythmLabel(t: Translate, rhythmId: string): string {
  return rhythmName(t, `physiology.rhythm.${kebabToCamel(rhythmId)}`) ?? rhythmId;
}

/** The name of a preset of the catalogue; its id when the panel has no text. */
export function presetLabel(t: Translate, presetId: string): string {
  return presetName(t, `physiology.preset.${kebabToCamel(presetId)}`) ?? presetId;
}
