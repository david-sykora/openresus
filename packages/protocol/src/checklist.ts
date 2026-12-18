import { z } from "zod";

import {
  CatalogueItemIdSchema,
  ChecklistCategoryIdSchema,
  ChecklistIdSchema,
  CriterionIdSchema,
} from "./catalogue-ids.js";
import { EVENT_LOG_ENTRY_TYPES } from "./event-log.js";
import { LocalizedTextSchema } from "./localized-text.js";

import type { EventLogEntryType } from "./event-log.js";

/** Most categories a checklist has. */
export const MAX_CHECKLIST_CATEGORIES = 24;

/** Most criteria a checklist has. */
export const MAX_CHECKLIST_ITEMS = 160;

/** Most catalogue items a matcher names. */
export const MAX_MATCHER_ITEM_IDS = 8;

/** Most fields a matcher compares for equality. */
export const MAX_PAYLOAD_FIELDS = 8;

/** Most fields a matcher compares with a lower bound (`payloadAtLeast`). */
export const MAX_PAYLOAD_AT_LEAST_FIELDS = 4;

/** Longest deadline a criterion can show, in milliseconds (one day). */
export const MAX_DEADLINE_MS = 86_400_000;

// Literal patterns (no RegExp constructor, no nested quantifier): the characters of the whole
// path are checked first, then each dot-separated segment.
const FIELD_PATH_CHARACTERS_PATTERN = /^[A-Za-z0-9.]{1,64}$/u;
const FIELD_PATH_SEGMENT_PATTERN = /^[A-Za-z][A-Za-z0-9]*$/u;

/**
 * A category of a checklist: an id (unique within the checklist) and its label. A scenario
 * compiles to one category per phase and one per group of extra tasks.
 */
export const ChecklistCategorySchema = z.strictObject({
  id: ChecklistCategoryIdSchema,
  label: LocalizedTextSchema,
});

function isEntryType(value: unknown): value is EventLogEntryType {
  return EVENT_LOG_ENTRY_TYPES.some((type) => type === value);
}

function isFieldPath(path: string): boolean {
  return path.split(".").every((segment) => FIELD_PATH_SEGMENT_PATTERN.test(segment));
}

/** Path of a field of an entry's payload (`value`, `flags.cprInProgress`). */
export const PayloadFieldPathSchema = z
  .string()
  .regex(FIELD_PATH_CHARACTERS_PATTERN)
  .refine(isFieldPath, { message: "segments must be words" });

/** A value a matcher compares a payload field with. */
export const PayloadValueSchema = z.union([z.string().max(100), z.number(), z.boolean()]);

/**
 * What an entry of the event log must look like to count for a criterion (used by the automatic
 * evaluation): its `entryType`, the payload fields it must equal (a flat record of field
 * paths to values), the numeric payload fields that must be at least a bound (`payloadAtLeast`),
 * for a `recordEvent` the catalogue items that count, and `nth`, the 1-based occurrence
 * that counts.
 */
export const ChecklistMatcherSchema = z
  .strictObject({
    entryType: z.custom<EventLogEntryType>(isEntryType),
    payloadEquals: z.record(PayloadFieldPathSchema, PayloadValueSchema).optional(),
    payloadAtLeast: z.record(PayloadFieldPathSchema, z.number()).optional(),
    catalogueItemIds: z.array(CatalogueItemIdSchema).min(1).max(MAX_MATCHER_ITEM_IDS).optional(),
    nth: z.int().positive().optional(),
  })
  .refine(
    (matcher) => matcher.catalogueItemIds === undefined || matcher.entryType === "recordEvent",
    {
      message: "catalogue items belong to a recordEvent matcher",
      path: ["catalogueItemIds"],
    },
  )
  .refine(
    (matcher) =>
      matcher.payloadEquals === undefined ||
      (Object.keys(matcher.payloadEquals).length > 0 &&
        Object.keys(matcher.payloadEquals).length <= MAX_PAYLOAD_FIELDS),
    { message: "payloadEquals names 1 to 8 fields", path: ["payloadEquals"] },
  )
  .refine(
    (matcher) =>
      matcher.payloadAtLeast === undefined ||
      (Object.keys(matcher.payloadAtLeast).length > 0 &&
        Object.keys(matcher.payloadAtLeast).length <= MAX_PAYLOAD_AT_LEAST_FIELDS),
    { message: "payloadAtLeast names 1 to 4 fields", path: ["payloadAtLeast"] },
  );

/**
 * A deadline a criterion shows: a time from the start of the run (display only) or a time from the
 * entry of a phase (`phaseEntry`, the entry `scenarioPhaseEntered` of that phase; a criterion met
 * later is `late`).
 */
export const ChecklistDeadlineSchema = z.union([
  z.strictObject({
    kind: z.literal("withinMs"),
    ms: z.int().positive().max(MAX_DEADLINE_MS),
    from: z.literal("runStart"),
  }),
  z.strictObject({
    kind: z.literal("withinMs"),
    ms: z.int().positive().max(MAX_DEADLINE_MS),
    from: z.literal("phaseEntry"),
    phaseId: ChecklistCategoryIdSchema,
  }),
]);

/** One criterion of a checklist. There are no points, weights, bands or roles. */
export const ChecklistItemSchema = z.strictObject({
  id: CriterionIdSchema,
  category: ChecklistCategoryIdSchema,
  label: LocalizedTextSchema,
  matcher: ChecklistMatcherSchema.optional(),
  deadline: ChecklistDeadlineSchema.optional(),
});

const ChecklistBaseSchema = z.strictObject({
  id: ChecklistIdSchema,
  version: z.int().positive(),
  title: LocalizedTextSchema,
  /** 1 to 24 categories, shown in this order. */
  categories: z.array(ChecklistCategorySchema).min(1).max(MAX_CHECKLIST_CATEGORIES),
  items: z.array(ChecklistItemSchema).max(MAX_CHECKLIST_ITEMS),
});

type ChecklistFields = z.infer<typeof ChecklistBaseSchema>;

function hasUniqueCategories(checklist: ChecklistFields): boolean {
  return new Set(checklist.categories.map(({ id }) => id)).size === checklist.categories.length;
}

function hasUniqueItemIds(checklist: ChecklistFields): boolean {
  return new Set(checklist.items.map(({ id }) => id)).size === checklist.items.length;
}

function itemsUseKnownCategories(checklist: ChecklistFields): boolean {
  const ids = new Set(checklist.categories.map(({ id }) => id));
  return checklist.items.every((item) => ids.has(item.category));
}

/**
 * An evaluation checklist: criteria in a free list of categories; a scenario without tasks
 * compiles to a checklist without criteria. Category ids and criterion ids are unique within the
 * checklist and every criterion names a category of the checklist.
 */
export const ChecklistSchema = ChecklistBaseSchema.refine(hasUniqueCategories, {
  message: "category ids must be unique",
  path: ["categories"],
})
  .refine(hasUniqueItemIds, { message: "criterion ids must be unique", path: ["items"] })
  .refine(itemsUseKnownCategories, {
    message: "every criterion needs a category of the checklist",
    path: ["items"],
  });

/** A category of a checklist. */
export type ChecklistCategory = z.infer<typeof ChecklistCategorySchema>;

/** What an entry must look like to count for a criterion. */
export type ChecklistMatcher = z.infer<typeof ChecklistMatcherSchema>;

/** A deadline a criterion shows. */
export type ChecklistDeadline = z.infer<typeof ChecklistDeadlineSchema>;

/** A criterion of a checklist. */
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

/** An evaluation checklist. */
export type Checklist = z.infer<typeof ChecklistSchema>;
