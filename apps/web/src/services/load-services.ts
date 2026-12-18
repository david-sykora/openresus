import type { AppServices, LandingServices } from "./app-services.js";

/** Loads the services of the routes once. */
export type LoadServices = () => Promise<AppServices>;

/** The module that builds the browser's services of the routes. */
export interface BrowserServicesModule {
  readonly createBrowserServices: (landing: LandingServices) => AppServices;
}

/** Fetches the module of the browser's services; a dynamic `import()` so it stays out of the entry. */
export type ImportBrowserServices = () => Promise<BrowserServicesModule>;

const importBrowserServices: ImportBrowserServices = () => import("./browser-services.js");

/**
 * Returns the function that loads the services of the routes. The browser's services (devices,
 * sockets, audio) are in a module of their own that is fetched the first time a route needs them
 * (LB-01, LB-05). A load that failed is forgotten, so "Try again" can start it again.
 *
 * @param landing - The services of the landing page, which the browser's services include.
 * @param provided - Services the caller supplies (tests); they replace the browser's.
 * @param fetchModule - Fetches the module of the browser's services; the dynamic import by default.
 */
export function createServicesLoader(
  landing: LandingServices,
  provided: AppServices | undefined,
  fetchModule: ImportBrowserServices = importBrowserServices,
): LoadServices {
  if (provided !== undefined) {
    return () => Promise.resolve(provided);
  }
  let loading: Promise<AppServices> | undefined;
  return () => {
    loading ??= fetchModule().then(
      (module) => module.createBrowserServices(landing),
      (error: unknown) => {
        // The module could not be fetched: forget the attempt so that a retry fetches it again, and
        // pass the failure on to the route, which shows its message.
        loading = undefined;
        throw error;
      },
    );
    return loading;
  };
}
