import { waitFor } from "@solidjs/testing-library";
import { expect } from "vitest";

/**
 * Time a test file gets to import the modules of a route before its tests. Vite transforms a module
 * the first time a test imports it, which is much slower than fetching a built chunk, so a test that
 * renders a lazy route loads the route's modules in `beforeAll` and the lazy import then resolves at once.
 */
export const ROUTE_PRELOAD_TIMEOUT_MS = 60_000;

/**
 * Waits until no lazy route is loading: the busy state of `lazyRoute` is gone. Call it after
 * rendering the app at the address of a route.
 */
export async function routeLoaded(): Promise<void> {
  await waitFor(
    () => {
      expect(document.querySelector('[role="status"][aria-busy="true"]')).toBeNull();
    },
    { timeout: ROUTE_PRELOAD_TIMEOUT_MS },
  );
}

/**
 * Loads the complete catalogues of both languages, so a route that opens in a test finds them
 * transformed (a route loads them before it renders, LB-03).
 */
export async function preloadCatalogues(): Promise<void> {
  const { loadCatalogue } = await import("@openresus/i18n/entry");
  await Promise.all([loadCatalogue("en"), loadCatalogue("cs")]);
}
