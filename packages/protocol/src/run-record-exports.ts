/**
 * Exports of the schemas of the run record: the event catalogue, the keys of its items and of the
 * checklists, and the payloads of the commands that write manual entries, corrections and
 * checklist marks. The package entry re-exports this file.
 *
 * @packageDocumentation
 */
export {
  CatalogueItemIdSchema,
  ChecklistCategoryIdSchema,
  ChecklistIdSchema,
  CriterionIdSchema,
  EventCatalogueIdSchema,
  MAX_CHECKLIST_KEY_LENGTH,
} from "./catalogue-ids.js";
export type {
  CatalogueItemId,
  ChecklistCategoryId,
  ChecklistId,
  CriterionId,
  EventCatalogueId,
} from "./catalogue-ids.js";
export { MAX_MESSAGE_KEY_LENGTH, MessageKeySchema } from "./message-key.js";
export type { MessageKey } from "./message-key.js";
export { kebabToCamel } from "./kebab-to-camel.js";
export {
  DoseUnitSchema,
  EVENT_ITEM_LABEL_KEY_PREFIX,
  EntryDoseTextSchema,
  EventCatalogueItemSchema,
  EventCatalogueSchema,
  EventDoseSchema,
  EventItemCategorySchema,
  EventRouteSchema,
  MAX_CATALOGUE_ITEMS,
  MAX_DOSE_AMOUNT,
  MAX_ENTRY_DOSE_TEXT_LENGTH,
  MAX_ITEM_DOSES,
} from "./event-catalogue.js";
export type {
  DoseUnit,
  EventCatalogue,
  EventCatalogueItem,
  EventDose,
  EventItemCategory,
  EventRoute,
} from "./event-catalogue.js";
export {
  AmendEventPayloadSchema,
  AnnotateEventPayloadSchema,
  CategoryNoteTextSchema,
  CheckedAmendEventPayloadSchema,
  CheckedRecordEventPayloadSchema,
  CriterionMarkSchema,
  EntryTextSchema,
  MAX_CATEGORY_NOTE_LENGTH,
  MAX_ENTRY_TEXT_LENGTH,
  MarkCriterionPayloadSchema,
  OccurredAtMsSchema,
  RecordEventPayloadSchema,
  RetractEventPayloadSchema,
  SelectChecklistPayloadSchema,
  SetCategoryNotePayloadSchema,
} from "./run-record.js";
export {
  ChecklistCategorySchema,
  ChecklistDeadlineSchema,
  ChecklistItemSchema,
  ChecklistMatcherSchema,
  ChecklistSchema,
  MAX_CHECKLIST_CATEGORIES,
  MAX_CHECKLIST_ITEMS,
  MAX_DEADLINE_MS,
  MAX_MATCHER_ITEM_IDS,
  MAX_PAYLOAD_AT_LEAST_FIELDS,
  MAX_PAYLOAD_FIELDS,
  PayloadFieldPathSchema,
  PayloadValueSchema,
} from "./checklist.js";
export type {
  Checklist,
  ChecklistCategory,
  ChecklistDeadline,
  ChecklistItem,
  ChecklistMatcher,
} from "./checklist.js";
export { EVENT_LOG_ENTRY_TYPES } from "./event-log.js";
