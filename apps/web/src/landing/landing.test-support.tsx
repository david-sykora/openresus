import { Route, Router } from "@solidjs/router";
import { render } from "@solidjs/testing-library";

import { createTranslator } from "@openresus/i18n";
import type { MissingTranslation } from "@openresus/i18n";
import { entryCatalogues } from "@openresus/i18n/entry";

import { createTestServices } from "../device-host/services.test-support.js";
import { TranslatorContext } from "../i18n/translator-context.js";
import { LandingServicesContext } from "../services/services-context.js";
import { LandingPage } from "./LandingPage.js";

import type { MediaQuery } from "../services/app-services.js";

/** A media query that matches only the one for reduced motion. */
function reducedMotionQuery(query: string): MediaQuery {
  return {
    matches: query === "(prefers-reduced-motion: reduce)",
    addEventListener(): void {
      // The answer never changes.
    },
    removeEventListener(): void {
      // Nothing was subscribed.
    },
  };
}

/** What a test chooses when it mounts the landing page. */
export interface MountLandingOptions {
  /** The language of the entry catalogues; English by default. */
  readonly locale?: string;
  /** Called for every key the catalogues do not hold. */
  readonly onMissing?: (event: MissingTranslation) => void;
  /** The visitor asks for reduced motion (`prefers-reduced-motion: reduce` matches). */
  readonly reducedMotion?: boolean;
}

/**
 * Mounts the landing page at `/` over the entry catalogues, the translator the real page has (LB-03),
 * with test services and a router, so the actions can navigate.
 */
export function mountLandingPage(options: MountLandingOptions = {}): void {
  // jsdom has no layout and does not scroll; a test that wants to see the scroll sets its own spy first.
  const scrollIntoView: unknown = Reflect.get(Element.prototype, "scrollIntoView");
  if (typeof scrollIntoView !== "function") {
    Element.prototype.scrollIntoView = (): void => undefined;
  }
  const { services: base } = createTestServices();
  const services =
    options.reducedMotion === true
      ? { ...base, matchMedia: (query: string): MediaQuery => reducedMotionQuery(query) }
      : base;
  const translator = createTranslator({
    locale: options.locale ?? "en",
    catalogues: entryCatalogues,
    ...(options.onMissing === undefined ? {} : { onMissing: options.onMissing }),
  });
  window.history.pushState({}, "", "/");
  render(() => (
    <TranslatorContext.Provider value={translator}>
      <LandingServicesContext.Provider value={services}>
        <Router>
          <Route path="/" component={LandingPage} />
        </Router>
      </LandingServicesContext.Provider>
    </TranslatorContext.Provider>
  ));
}
