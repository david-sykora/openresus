import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { createTestServices } from "../device-host/services.test-support.js";
import {
  LandingServicesContext,
  ServicesContext,
  ServicesError,
  useLandingServices,
  useServices,
} from "./services-context.js";

import type { AppServices, LandingServices } from "./app-services.js";
import type { Component } from "solid-js";

afterEach(cleanup);

let landingSeen: LandingServices | undefined;
let fullSeen: AppServices | undefined;

const LandingProbe: Component = () => {
  landingSeen = useLandingServices();
  return <span />;
};

const FullProbe: Component = () => {
  fullSeen = useServices();
  return <span />;
};

describe("services contexts", () => {
  it("LB-05 gives a component of the landing page the landing services without the full ones", () => {
    const { services } = createTestServices();
    const landing: LandingServices = {
      httpGet: services.httpGet,
      httpPost: services.httpPost,
      logger: services.logger,
      matchMedia: services.matchMedia,
      writeClipboard: services.writeClipboard,
      localStore: services.localStore,
      sessionStore: services.sessionStore,
      analytics: services.analytics,
    };
    render(() => (
      <LandingServicesContext.Provider value={landing}>
        <LandingProbe />
      </LandingServicesContext.Provider>
    ));
    expect(landingSeen).toBe(landing);
  });

  it("LB-05 lets a component of the landing page use the full services of a route or a test", () => {
    const { services } = createTestServices();
    render(() => (
      <ServicesContext.Provider value={services}>
        <LandingProbe />
        <FullProbe />
      </ServicesContext.Provider>
    ));
    expect(landingSeen).toBe(services);
    expect(fullSeen).toBe(services);
  });

  it("LB-05 does not give the full services to a component that only has the landing ones", () => {
    const { services } = createTestServices();
    expect(() =>
      render(() => (
        <LandingServicesContext.Provider value={services}>
          <FullProbe />
        </LandingServicesContext.Provider>
      )),
    ).toThrow(ServicesError);
  });

  it("LB-05 throws a ServicesError without any provider", () => {
    expect(() => render(() => <LandingProbe />)).toThrow(ServicesError);
  });
});
