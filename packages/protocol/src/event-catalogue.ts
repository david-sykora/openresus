import { z } from "zod";

import { CatalogueItemIdSchema, EventCatalogueIdSchema } from "./catalogue-ids.js";
import { kebabToCamel } from "./kebab-to-camel.js";
import { MessageKeySchema } from "./message-key.js";

/** Longest dose text of a manual entry, in characters. */
export const MAX_ENTRY_DOSE_TEXT_LENGTH = 40;

/** Most dose texts an item of the event catalogue offers. */
export const MAX_ITEM_DOSES = 4;

/** Most items an event catalogue has. */
export const MAX_CATALOGUE_ITEMS = 200;

/** Prefix of the message key of the label of an event catalogue item. */
export const EVENT_ITEM_LABEL_KEY_PREFIX = "controlPanel.events.item.";

/** Kinds of item of the event catalogue. */
export const EventItemCategorySchema = z.enum(["drug", "call", "procedure", "state"]);

/**
 * How a drug reaches the patient: intravenous (`iv`), intraosseous (`io`), intramuscular (`im`) or
 * intranasal (`in`).
 */
export const EventRouteSchema = z.enum(["iv", "io", "im", "in"]);

/** Units of a catalogue dose. */
export const DoseUnitSchema = z.enum(["mg", "g", "µg", "ml"]);

/** Largest amount of a catalogue dose. */
export const MAX_DOSE_AMOUNT = 10_000;

/**
 * A dose the event catalogue offers, as a number and a unit, so every language writes it its own
 * way (`0.5 mg`, `0,5 mg`): the amount, its unit, the strength of the solution in percent for a
 * volume (`50 ml` of `8.4` %), and the route this dose is always recorded with (the route chosen in
 * the control panel when absent).
 */
export const EventDoseSchema = z.strictObject({
  amount: z.number().positive().max(MAX_DOSE_AMOUNT),
  unit: DoseUnitSchema,
  concentrationPercent: z.number().positive().max(100).optional(),
  route: EventRouteSchema.optional(),
});

/** Dose of a manual entry as free text, 1 to 40 characters (`1 mg`, `0,5 mg`); kept as sent. */
export const EntryDoseTextSchema = z.string().min(1).max(MAX_ENTRY_DOSE_TEXT_LENGTH);

/**
 * One thing an instructor can record: a drug, a call, a procedure or a state. `doses` are the
 * doses offered (the first is the default), `routes` the routes it can be given by (drugs
 * only), `freeText` says the entry needs a name or text, `pairWith` names the item that
 * completes a call (`ems-called` is paired with `ems-arrived`). The route of a dose is one of the
 * item's routes.
 */
export const EventCatalogueItemSchema = z
  .strictObject({
    id: CatalogueItemIdSchema,
    category: EventItemCategorySchema,
    /** Message key `controlPanel.events.item.<camelCaseId>`. */
    labelKey: MessageKeySchema,
    doses: z.array(EventDoseSchema).max(MAX_ITEM_DOSES),
    routes: z.array(EventRouteSchema).max(EventRouteSchema.options.length),
    freeText: z.boolean().optional(),
    pairWith: CatalogueItemIdSchema.optional(),
  })
  .refine((item) => item.labelKey === `${EVENT_ITEM_LABEL_KEY_PREFIX}${kebabToCamel(item.id)}`, {
    message: "labelKey must be controlPanel.events.item.<camelCaseId>",
    path: ["labelKey"],
  })
  .refine((item) => item.routes.length === 0 || item.category === "drug", {
    message: "only a drug has routes",
    path: ["routes"],
  })
  .refine((item) => new Set(item.routes).size === item.routes.length, {
    message: "routes must be unique",
    path: ["routes"],
  })
  .refine(
    (item) => new Set(item.doses.map((dose) => JSON.stringify(dose))).size === item.doses.length,
    { message: "doses must be unique", path: ["doses"] },
  )
  .refine(
    (item) =>
      item.doses.every((dose) => dose.route === undefined || item.routes.includes(dose.route)),
    { message: "the route of a dose must be a route of the item", path: ["doses"] },
  )
  .refine((item) => item.pairWith === undefined || item.category === "call", {
    message: "only a call is paired with another item",
    path: ["pairWith"],
  })
  .refine((item) => item.pairWith !== item.id, {
    message: "an item cannot be paired with itself",
    path: ["pairWith"],
  });

/** An item of the event catalogue. */
export type EventCatalogueItem = z.infer<typeof EventCatalogueItemSchema>;

function hasUniqueItemIds(items: readonly EventCatalogueItem[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

function pairsResolve(items: readonly EventCatalogueItem[]): boolean {
  const ids = new Set(items.map((item) => item.id));
  return items.every((item) => item.pairWith === undefined || ids.has(item.pairWith));
}

/**
 * A catalogue of recordable events: an id, a version (it grows when items are added; items are
 * never removed or renamed) and its items. Ids are unique and every `pairWith` names an item of
 * the same catalogue.
 */
export const EventCatalogueSchema = z
  .strictObject({
    id: EventCatalogueIdSchema,
    version: z.int().positive(),
    items: z.array(EventCatalogueItemSchema).min(1).max(MAX_CATALOGUE_ITEMS),
  })
  .refine((catalogue) => hasUniqueItemIds(catalogue.items), {
    message: "item ids must be unique",
    path: ["items"],
  })
  .refine((catalogue) => pairsResolve(catalogue.items), {
    message: "pairWith must name an item of the catalogue",
    path: ["items"],
  });

/** A kind of item of the event catalogue. */
export type EventItemCategory = z.infer<typeof EventItemCategorySchema>;

/** A route of a drug. */
export type EventRoute = z.infer<typeof EventRouteSchema>;

/** A unit of a catalogue dose. */
export type DoseUnit = z.infer<typeof DoseUnitSchema>;

/** A dose the event catalogue offers. */
export type EventDose = z.infer<typeof EventDoseSchema>;

/** A catalogue of recordable events. */
export type EventCatalogue = z.infer<typeof EventCatalogueSchema>;
