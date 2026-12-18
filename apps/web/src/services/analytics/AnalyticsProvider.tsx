import { onMount, untrack } from "solid-js";

import { ANALYTICS_OFF, AnalyticsContext } from "./analytics-context.js";
import { createAnalytics } from "./start-analytics.js";

import type { AppServices, LandingServices } from "../app-services.js";
import type { AnalyticsDeps } from "./start-analytics.js";
import type { ParentComponent } from "solid-js";

/** What a test or the host of the app may decide about analytics: everything but the storage and the gate. */
export type AnalyticsOptions = Omit<AnalyticsDeps, "store" | "gate">;

/** The parts of the app's props that decide whether analytics runs. */
export interface AnalyticsAppSettings {
  /** The services of the routes; present only in tests. */
  readonly services?: AppServices | undefined;
  /** Where the client config comes from, and so on; present only in tests. */
  readonly analytics?: AnalyticsOptions | undefined;
}

/** Props of {@link AnalyticsProvider}. */
export interface AnalyticsProviderProps {
  /** The props of the app root. */
  readonly app: AnalyticsAppSettings;
  /** The services of the landing page: the REST client and the local storage. */
  readonly services: LandingServices;
}

/**
 * Provides the analytics of the app to its pages. It asks the server once, after the first render,
 * whether analytics is on, so that the question never delays the first paint (AN-04).
 *
 * In the browser the request goes to the page's own server. An app that was given its own services
 * (a test) does not ask unless it was also given `analytics` options, so a test of another feature
 * sees no extra request.
 */
export const AnalyticsProvider: ParentComponent<AnalyticsProviderProps> = (props) => {
  // The props of the app root and its services are fixed for the life of the app.
  const app = untrack(() => props.app);
  const services = untrack(() => props.services);
  const options: AnalyticsOptions | undefined =
    app.analytics ?? (app.services === undefined ? { httpGet: services.httpGet } : undefined);
  const analytics =
    options === undefined
      ? undefined
      : createAnalytics({ ...options, store: services.localStore, gate: services.analytics });
  onMount(() => {
    analytics?.start();
  });
  return (
    <AnalyticsContext.Provider value={analytics?.state ?? ANALYTICS_OFF}>
      {props.children}
    </AnalyticsContext.Provider>
  );
};
