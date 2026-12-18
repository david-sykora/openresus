import { SessionTimeMsSchema } from "@openresus/protocol";
import type {
  EventCatalogueItem,
  EventRoute,
  InstructorCommand,
  SessionTimeMs,
} from "@openresus/protocol";

/** Longest name of a drug that is not in the catalogue, in characters. */
export const MAX_DRUG_NAME_LENGTH = 80;

/** The optional time of a `recordEvent`. */
interface EntryTimeFields {
  readonly occurredAtMs?: SessionTimeMs;
}

/** The time of an entry: absent for "now", else the session time it happened at. */
function timeFields(atMs: number | undefined): EntryTimeFields {
  return atMs === undefined ? {} : { occurredAtMs: SessionTimeMsSchema.parse(atMs) };
}

/**
 * The command for a dose button: the item, the dose text and, for an item that lists routes, the
 * selected route. An item without routes sends none.
 *
 * @param item - The drug item.
 * @param doseText - The dose on the button.
 * @param route - The selected route.
 * @param atMs - The time to send; none for "now".
 * @returns The `recordEvent` command.
 */
export function doseCommand(
  item: EventCatalogueItem,
  doseText: string,
  route: EventRoute,
  atMs: number | undefined,
): InstructorCommand {
  return {
    type: "recordEvent",
    catalogueItemId: item.id,
    doseText,
    ...(item.routes.includes(route) ? { route } : {}),
    ...timeFields(atMs),
  };
}

/**
 * The command for a drug with a name of its own (`other-drug`): the name as `text`, the dose only
 * when one was typed.
 *
 * @param item - The `other-drug` item.
 * @param name - The name of the drug, already trimmed and not empty.
 * @param doseText - The typed dose, trimmed; empty for none.
 * @param route - The selected route.
 * @param atMs - The time to send; none for "now".
 * @returns The `recordEvent` command.
 */
export function customDrugCommand(
  item: EventCatalogueItem,
  name: string,
  doseText: string,
  route: EventRoute,
  atMs: number | undefined,
): InstructorCommand {
  return {
    type: "recordEvent",
    catalogueItemId: item.id,
    text: name,
    ...(doseText === "" ? {} : { doseText }),
    ...(item.routes.includes(route) ? { route } : {}),
    ...timeFields(atMs),
  };
}

/**
 * The command for a call, a procedure or a state item: the item alone.
 *
 * @param item - The catalogue item.
 * @param atMs - The time to send; none for "now".
 * @returns The `recordEvent` command.
 */
export function itemCommand(item: EventCatalogueItem, atMs: number | undefined): InstructorCommand {
  return { type: "recordEvent", catalogueItemId: item.id, ...timeFields(atMs) };
}

/**
 * The command for a note: the text alone, as a free note.
 *
 * @param text - The trimmed text, 1 to 500 characters.
 * @param atMs - The time to send; none for "now".
 * @returns The `recordEvent` command.
 */
export function noteCommand(text: string, atMs: number | undefined): InstructorCommand {
  return { type: "recordEvent", text, ...timeFields(atMs) };
}
