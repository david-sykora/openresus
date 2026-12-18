import { z } from "zod";

import {
  CatalogueItemIdSchema,
  ChecklistCategoryIdSchema,
  ChecklistIdSchema,
  CriterionIdSchema,
} from "./catalogue-ids.js";
import { EntryDoseTextSchema, EventRouteSchema } from "./event-catalogue.js";
import { SessionTimeMsSchema } from "./identifiers.js";

/** Longest text of a manual entry, a correction or an annotation, in characters. */
export const MAX_ENTRY_TEXT_LENGTH = 500;

/** Longest note of a checklist category, in characters. */
export const MAX_CATEGORY_NOTE_LENGTH = 2000;

/** Text of a manual entry, a correction or an annotation, 1 to 500 characters; kept as sent. */
export const EntryTextSchema = z.string().min(1).max(MAX_ENTRY_TEXT_LENGTH);

/** Note of a checklist category, 0 to 2000 characters; the empty text clears the note. */
export const CategoryNoteTextSchema = z.string().max(MAX_CATEGORY_NOTE_LENGTH);

/** The session time something happened at, when that is not the time it was recorded. */
export const OccurredAtMsSchema = SessionTimeMsSchema;

/** The mark an instructor gives a criterion: `met`, `notMet`, or `clear` to take the mark back. */
export const CriterionMarkSchema = z.enum(["met", "notMet", "clear"]);

/**
 * Fields of the `recordEvent` command: an item of the event catalogue with an optional dose,
 * route, text and time, or a free note (a `text` without an item). The server keeps the fields
 * as sent.
 */
export const RecordEventPayloadSchema = z.strictObject({
  /** The catalogue item (`adrenaline`); absent for a free note. */
  catalogueItemId: CatalogueItemIdSchema.optional(),
  /** Dose as free text, 1 to 40 characters (`1 mg`). */
  doseText: EntryDoseTextSchema.optional(),
  /** `iv` or `io`; only for an item that lists routes. */
  route: EventRouteSchema.optional(),
  /** Name or text, 1 to 500 characters; required for a free note and for a free-text item. */
  text: EntryTextSchema.optional(),
  /** Session time it happened at; the time of the command when absent. */
  occurredAtMs: OccurredAtMsSchema.optional(),
});

/** Fields of the `amendEvent` command: new values for an earlier `recordEvent`. */
export const AmendEventPayloadSchema = z.strictObject({
  /** `seq` of the `recordEvent` entry that is corrected. */
  targetSeq: z.int().positive(),
  /** The corrected session time. */
  occurredAtMs: OccurredAtMsSchema.optional(),
  /** The corrected dose text. */
  doseText: EntryDoseTextSchema.optional(),
  /** The corrected text. */
  text: EntryTextSchema.optional(),
});

/** Fields of the `retractEvent` command: takes back a `recordEvent` or a `markCriterion`. */
export const RetractEventPayloadSchema = z.strictObject({
  /** `seq` of the entry that is taken back. */
  targetSeq: z.int().positive(),
});

/** Fields of the `annotateEvent` command: a comment on any entry. */
export const AnnotateEventPayloadSchema = z.strictObject({
  /** `seq` of the entry that is commented. */
  targetSeq: z.int().positive(),
  /** The comment, 1 to 500 characters. */
  text: EntryTextSchema,
});

/**
 * Payload of the server-written `selectChecklist` entry: the checklist of the run. The server writes
 * it with the compiled id next to `scenarioSelected`, and with `null` when the scenario is taken
 * back. No client sends it: the instructor chooses a scenario, never a checklist.
 */
export const SelectChecklistPayloadSchema = z.strictObject({
  /** The checklist the run uses, or `null` for none. */
  checklistId: ChecklistIdSchema.nullable(),
});

/** Fields of the `markCriterion` command. */
export const MarkCriterionPayloadSchema = z.strictObject({
  /** A criterion of the selected checklist. */
  criterionId: CriterionIdSchema,
  /** The mark. */
  mark: CriterionMarkSchema,
  /** Session time the criterion was met or missed at; the time of the command when absent. */
  atMs: SessionTimeMsSchema.optional(),
});

/** Fields of the `setCategoryNote` command. */
export const SetCategoryNotePayloadSchema = z.strictObject({
  /** A category of the checklist of the selected scenario. */
  categoryId: ChecklistCategoryIdSchema,
  /** The note, 0 to 2000 characters; the empty text clears it. */
  text: CategoryNoteTextSchema,
});

/** Fields of a `recordEvent` that a refinement looks at. */
export interface RecordEventFields {
  readonly catalogueItemId?: z.infer<typeof CatalogueItemIdSchema> | undefined;
  readonly doseText?: string | undefined;
  readonly route?: z.infer<typeof EventRouteSchema> | undefined;
  readonly text?: string | undefined;
}

/** Fields of an `amendEvent` that a refinement looks at. */
export interface AmendEventFields {
  readonly occurredAtMs?: number | undefined;
  readonly doseText?: string | undefined;
  readonly text?: string | undefined;
}

/**
 * A `recordEvent` is either a catalogue item (with optional dose, route and text) or a free note:
 * a text with no item, no dose and no route.
 *
 * @param fields - The fields of the command.
 * @returns `true` when it is one of the two.
 */
export function isItemOrFreeNote(fields: RecordEventFields): boolean {
  if (fields.catalogueItemId !== undefined) {
    return true;
  }
  return fields.text !== undefined && fields.doseText === undefined && fields.route === undefined;
}

/**
 * An `amendEvent` changes at least one value.
 *
 * @param fields - The fields of the command.
 * @returns `true` when the time, the dose or the text is given.
 */
export function hasAmendment(fields: AmendEventFields): boolean {
  return (
    fields.occurredAtMs !== undefined || fields.doseText !== undefined || fields.text !== undefined
  );
}

/** Message of the refinement {@link isItemOrFreeNote}. */
export const ITEM_OR_FREE_NOTE_MESSAGE =
  "an entry needs a catalogue item, or a text without item, dose and route";

/** Message of the refinement {@link hasAmendment}. */
export const AMENDMENT_MESSAGE = "an amendment changes the time, the dose or the text";

/** The `recordEvent` payload with the rule that it is an item or a free note. */
export const CheckedRecordEventPayloadSchema = RecordEventPayloadSchema.refine(isItemOrFreeNote, {
  message: ITEM_OR_FREE_NOTE_MESSAGE,
});

/** The `amendEvent` payload with the rule that it changes something. */
export const CheckedAmendEventPayloadSchema = AmendEventPayloadSchema.refine(hasAmendment, {
  message: AMENDMENT_MESSAGE,
});
