import { render } from "@solidjs/testing-library";
import { untrack } from "solid-js";

import { catalogues, createTranslator } from "@openresus/i18n";

import { TranslatorContext } from "./translator-context.js";

import type { JSX, ParentComponent } from "solid-js";

/** Props of {@link FullCatalogues}. */
export interface FullCataloguesProps {
  /** The language of the translator; English by default. */
  readonly locale?: string;
}

/**
 * Provides a translator over the complete catalogues, for a test that renders a component of a
 * route without the app root. The default translator of the app holds only what the landing page
 * needs (LB-03).
 */
export const FullCatalogues: ParentComponent<FullCataloguesProps> = (props) => {
  // The language is fixed for the life of the provider.
  const translator = createTranslator({ locale: untrack(() => props.locale) ?? "en", catalogues });
  return (
    <TranslatorContext.Provider value={translator}>{props.children}</TranslatorContext.Provider>
  );
};

/**
 * Renders `ui` like `render` of the testing library, with {@link FullCatalogues} around it.
 *
 * @param ui - What to render.
 * @returns The result of `render`.
 */
export function renderWithCatalogues(ui: () => JSX.Element): ReturnType<typeof render> {
  return render(() => <FullCatalogues>{ui()}</FullCatalogues>);
}
