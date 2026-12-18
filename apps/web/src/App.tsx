import { Route, Router } from "@solidjs/router";
import { createEffect, createSignal, untrack } from "solid-js";

import { entryCatalogues, loadCatalogue } from "@openresus/i18n/entry";

import { createCatalogueStore } from "./i18n/catalogue-store.js";
import { LocaleContext } from "./i18n/locale-choice.js";
import { rememberLocale, storedLocale } from "./i18n/locale-store.js";
import { resolveLocale } from "./i18n/locale.js";
import { createReactiveTranslator } from "./i18n/reactive-translator.js";
import { TranslatorContext } from "./i18n/translator-context.js";
import { HomePage } from "./routes/HomePage.js";
import {
  ControlRunRoute,
  ControlSetupRoute,
  DevInstructorRoute,
  DevLayoutRoute,
  DevTwelveLeadRoute,
  DevUiRoute,
  DeviceRoute,
  DevicePickerRoute,
} from "./routes/lazy-routes.js";
import { RouteEnvironmentContext } from "./routes/route-environment.js";
import { AnalyticsProvider } from "./services/analytics/AnalyticsProvider.js";
import { createLandingServices } from "./services/browser-landing-services.js";
import { createServicesLoader } from "./services/load-services.js";
import { LandingServicesContext } from "./services/services-context.js";
import { withRouteTheme } from "./theme/route-theme.js";
import { ThemeProvider } from "./theme/ThemeProvider.js";

import type { CatalogueSource, CatalogueStore } from "./i18n/catalogue-store.js";
import type { AnalyticsOptions } from "./services/analytics/AnalyticsProvider.js";
import type { AppServices, LandingServices } from "./services/app-services.js";
import type { Component } from "solid-js";

/** Props of {@link App}. */
export interface AppProps {
  /** Where the message catalogues come from; the generated ones when omitted. Tests pass their own. */
  readonly catalogues?: CatalogueSource;
  /**
   * The services of every route; the browser's when omitted. The browser's are loaded with the first
   * route that needs them, the landing page never loads them (LB-05).
   */
  readonly services?: AppServices;
  /**
   * Analytics, for the tests: where the client config comes from and how its chunk is loaded. An app
   * given its own `services` and no `analytics` never asks whether analytics is on.
   */
  readonly analytics?: AnalyticsOptions;
}

function initialLocale(store: CatalogueStore, services: LandingServices): string {
  return (
    storedLocale(services.localStore, store.locales) ??
    resolveLocale(navigator.languages, store.locales)
  );
}

// The landing page is the entry of the app and follows the viewer's theme; every other route loads
// its code when it is opened (LB-01, `routes/lazy-routes.ts`).
const ThemedHomePage = withRouteTheme("viewer", HomePage);

/**
 * The app root. A stored language wins over the browser languages; English is
 * the fallback. The translator, the language choice and the services are provided
 * to every route.
 */
export const App: Component<AppProps> = (props) => {
  // The services are fixed for the life of the app.
  const provided = untrack(() => props.services);
  const landing = provided ?? createLandingServices();
  const store = createCatalogueStore(
    untrack(() => props.catalogues) ?? { entry: entryCatalogues, load: loadCatalogue },
  );
  const [locale, setLocale] = createSignal(initialLocale(store, landing));
  const [refusals, setRefusals] = createSignal(0);
  const translator = createReactiveTranslator(locale, store.catalogues);
  // The number of the latest choice: a slower load of an earlier choice must not override it.
  let latestChoice = 0;
  const chooseLocale = (next: string): void => {
    latestChoice += 1;
    const choice = latestChoice;
    const apply = (): void => {
      if (choice !== latestChoice) {
        return;
      }
      rememberLocale(landing.localStore, next);
      setLocale(next);
    };
    if (!store.wanted()) {
      apply();
      return;
    }
    // A route is open: its texts need the complete catalogue of the new language before they switch.
    void store.load(next).then(apply, () => {
      // The catalogue could not be loaded (offline): the language stays as it is, and the switch
      // shows it again.
      if (choice === latestChoice) {
        setRefusals((count) => count + 1);
      }
    });
  };
  const environment = { catalogues: store, loadServices: createServicesLoader(landing, provided) };

  createEffect(() => {
    document.documentElement.lang = locale();
  });

  return (
    <TranslatorContext.Provider value={translator}>
      <LocaleContext.Provider value={{ locale, setLocale: chooseLocale, refusals }}>
        <LandingServicesContext.Provider value={landing}>
          <RouteEnvironmentContext.Provider value={environment}>
            <AnalyticsProvider app={props} services={landing}>
              <ThemeProvider services={landing}>
                <Router>
                  <Route path="/" component={ThemedHomePage} />
                  <Route path="/d/:code" component={DevicePickerRoute} />
                  <Route path="/d/:code/:deviceId" component={DeviceRoute} />
                  <Route path="/control/:sessionId/setup" component={ControlSetupRoute} />
                  <Route path="/control/:sessionId" component={ControlRunRoute} />
                  <Route path="/dev/layout/:deviceId" component={DevLayoutRoute} />
                  <Route path="/dev/instructor/:sessionId" component={DevInstructorRoute} />
                  <Route path="/dev/ui" component={DevUiRoute} />
                  <Route path="/dev/twelve-lead" component={DevTwelveLeadRoute} />
                </Router>
              </ThemeProvider>
            </AnalyticsProvider>
          </RouteEnvironmentContext.Provider>
        </LandingServicesContext.Provider>
      </LocaleContext.Provider>
    </TranslatorContext.Provider>
  );
};
