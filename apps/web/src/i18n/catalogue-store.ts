import { createSignal } from "solid-js";

import type { Catalogue, Catalogues } from "@openresus/i18n";

import type { Accessor } from "solid-js";

/** Where the catalogues come from. */
export interface CatalogueSource {
  /** What the first page needs, for every locale; available at once. */
  readonly entry: Catalogues;
  /** Loads the complete catalogue of one locale. */
  readonly load: (locale: string) => Promise<Catalogue>;
}

/**
 * The message catalogues of the app. The landing page runs on the entry part; a route loads the
 * complete catalogue of the language before it renders (LB-03).
 */
export interface CatalogueStore {
  /** The catalogues known now: the entry, with the complete catalogue of every locale loaded. */
  readonly catalogues: Accessor<Catalogues>;
  /** The locales that have a catalogue. */
  readonly locales: readonly string[];
  /**
   * Whether a route that needs the complete catalogue is open. While one is, a language change loads
   * the complete catalogue of the new language before it applies; on the landing page it loads nothing.
   */
  readonly wanted: () => boolean;
  /**
   * Called by a route that needs the complete catalogue, for as long as it is open.
   *
   * @returns The function that releases the hold when the route is left.
   */
  readonly hold: () => () => void;
  /**
   * Loads the complete catalogue of `locale`, once. A loaded locale resolves at once; a failed load is
   * forgotten, so the next call tries again.
   *
   * @param locale - A locale of {@link CatalogueStore.locales}.
   */
  readonly load: (locale: string) => Promise<void>;
}

/**
 * Creates the store of an app.
 *
 * @param source - The entry catalogues and the loader of the complete ones.
 */
export function createCatalogueStore(source: CatalogueSource): CatalogueStore {
  const [catalogues, setCatalogues] = createSignal<Catalogues>(source.entry);
  const pending = new Map<string, Promise<void>>();
  let holds = 0;
  const load = (locale: string): Promise<void> => {
    const existing = pending.get(locale);
    if (existing !== undefined) {
      return existing;
    }
    const started = source.load(locale).then(
      (catalogue) => {
        setCatalogues((known) => ({ ...known, [locale]: catalogue }));
      },
      (error: unknown) => {
        // The load failed (offline, a new build replaced the file): forget it so that a retry
        // starts again, and tell the caller.
        pending.delete(locale);
        throw error;
      },
    );
    pending.set(locale, started);
    return started;
  };
  return {
    catalogues,
    locales: Object.keys(source.entry),
    wanted: () => holds > 0,
    hold: (): (() => void) => {
      holds += 1;
      let released = false;
      return (): void => {
        if (!released) {
          released = true;
          holds -= 1;
        }
      };
    },
    load,
  };
}
