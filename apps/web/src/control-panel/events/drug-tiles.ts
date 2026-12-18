import type { Translator } from "@openresus/i18n";
import type { EventCatalogueItem, EventDose } from "@openresus/protocol";

import { normaliseSearch } from "../settings/setup-form-model.js";
import { itemName } from "./item-text.js";

/** One tile of "More drugs": a drug with one of its doses (MD-04). */
export interface DrugTileModel {
  readonly item: EventCatalogueItem;
  readonly dose: EventDose;
  /** The translated name of the drug, which the search looks at. */
  readonly name: string;
}

/**
 * One tile for each drug and dose, in catalogue order (MD-04).
 *
 * @param t - Translates the label key of a drug.
 * @param drugs - The drugs, in catalogue order.
 */
export function drugTileModels(
  t: Translator["t"],
  drugs: readonly EventCatalogueItem[],
): readonly DrugTileModel[] {
  return drugs.flatMap((item) => {
    const name = itemName(t, item);
    return item.doses.map((dose) => ({ item, dose, name }));
  });
}

/**
 * The tiles whose drug name contains the search text, without regard to case or diacritics. An
 * empty search keeps every tile (MD-04).
 */
export function matchingTiles(
  tiles: readonly DrugTileModel[],
  query: string,
): readonly DrugTileModel[] {
  const wanted = normaliseSearch(query.trim());
  return tiles.filter((tile) => normaliseSearch(tile.name).includes(wanted));
}
