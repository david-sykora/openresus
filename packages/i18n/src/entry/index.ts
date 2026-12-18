/**
 * The catalogues for an app whose first page must stay small: the entry holds the namespaces and
 * keys of that page, and `loadCatalogue` imports the complete catalogues when a route needs them.
 * The translation function is exported here as well, so the first page never imports the package
 * root: the root re-exports the complete catalogues, and a bundle that holds them for the routes
 * keeps that re-export as an import the first page would load (LB-03). Importing this entry point
 * does not import the complete catalogues.
 *
 * @packageDocumentation
 */
export { entryCatalogues } from "../entry-catalogues.generated.js";
export { FALLBACK_LOCALE, createTranslator } from "../translator.js";
export { loadCatalogue } from "./load-catalogue.js";
