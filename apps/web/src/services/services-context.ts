import { createContext, useContext } from "solid-js";

import { AppError } from "@openresus/kernel";

import type { AppServices, LandingServices } from "./app-services.js";

/** Machine-readable reason of a {@link ServicesError}. */
export type ServicesErrorCode = "SERVICES_MISSING";

/** Thrown when a component asks for services and no app root or route provided them. */
export class ServicesError extends AppError<ServicesErrorCode> {}

/** The services of the landing page; the app root provides them. */
export const LandingServicesContext = createContext<LandingServices>();

/** All services; a route provides them after its code has loaded, tests provide fakes. */
export const ServicesContext = createContext<AppServices>();

/**
 * Returns the services of the landing page: the ones of the nearest landing provider, else the full
 * services (a test or a route). Components shared by the landing page and the routes use this.
 */
export function useLandingServices(): LandingServices {
  const services = useContext(LandingServicesContext) ?? useContext(ServicesContext);
  if (services === undefined) {
    throw new ServicesError("SERVICES_MISSING", "No services were provided to this component");
  }
  return services;
}

/** Returns the services of the nearest `ServicesContext.Provider`; only routes and tests provide them. */
export function useServices(): AppServices {
  const services = useContext(ServicesContext);
  if (services === undefined) {
    throw new ServicesError("SERVICES_MISSING", "No services were provided to this component");
  }
  return services;
}
