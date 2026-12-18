import type { EventCatalogue, EventCatalogueItem } from "@openresus/protocol";

import { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";

/**
 * Looks an item up in an event catalogue.
 *
 * @param catalogue - The catalogue.
 * @param itemId - The item key.
 * @returns The item; `undefined` when the catalogue has none with that key.
 */
export function findCatalogueItem(
  catalogue: EventCatalogue,
  itemId: string,
): EventCatalogueItem | undefined {
  return catalogue.items.find((item) => item.id === itemId);
}

/**
 * Looks an item up in the built-in event catalogue.
 *
 * @param itemId - The item key.
 * @returns The item; `undefined` when the built-in catalogue has none with that key.
 */
export function findBuiltinCatalogueItem(itemId: string): EventCatalogueItem | undefined {
  return findCatalogueItem(BUILTIN_EVENT_CATALOGUE, itemId);
}
