import { I18nError } from "../errors.js";

import type { Catalogue } from "../catalogue-types.js";

/**
 * Loads the complete catalogue of a locale. The module of the complete catalogues of every locale
 * is imported now, as one chunk: the routes import the same module statically (the plain texts of
 * the device host and the devices read every locale), so a chunk per locale would only add a
 * second copy (LB-03).
 *
 * @param locale - A locale of the catalogues, for example `cs`.
 * @returns The catalogue; the promise rejects when the code of the catalogues cannot be loaded.
 * @throws I18nError `UNKNOWN_LOCALE` (as a rejection) when no catalogue exists for `locale`.
 */
export async function loadCatalogue(locale: string): Promise<Catalogue> {
  const { catalogues } = await import("../catalogues.generated.js");
  const catalogue = new Map(Object.entries(catalogues)).get(locale);
  if (catalogue === undefined) {
    throw new I18nError("UNKNOWN_LOCALE", `there is no catalogue for "${locale}"`);
  }
  return catalogue;
}
