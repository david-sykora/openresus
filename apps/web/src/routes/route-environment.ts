import { createContext, useContext } from "solid-js";

import { AppError } from "@openresus/kernel";

import type { CatalogueStore } from "../i18n/catalogue-store.js";
import type { AppServices } from "../services/app-services.js";

/** What every route except the landing page needs before it renders (LB-01, LB-03). */
export interface RouteEnvironment {
  /** The message catalogues; a route loads the complete catalogue of the language. */
  readonly catalogues: CatalogueStore;
  /** Loads the services of the routes (devices, sockets, audio) once and resolves with them. */
  readonly loadServices: () => Promise<AppServices>;
}

/** Machine-readable reason of a {@link RouteEnvironmentError}. */
export type RouteEnvironmentErrorCode = "ENVIRONMENT_MISSING";

/** Thrown when a route renders without an app root around it. */
export class RouteEnvironmentError extends AppError<RouteEnvironmentErrorCode> {}

/** The environment of the routes; the app root provides it. */
export const RouteEnvironmentContext = createContext<RouteEnvironment>();

/** Returns the environment of the nearest provider. */
export function useRouteEnvironment(): RouteEnvironment {
  const environment = useContext(RouteEnvironmentContext);
  if (environment === undefined) {
    throw new RouteEnvironmentError(
      "ENVIRONMENT_MISSING",
      "A route needs the environment the app root provides",
    );
  }
  return environment;
}
