import { Route, Router } from "@solidjs/router";
import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DeviceIdSchema } from "@openresus/protocol";

import { App } from "../App.js";
import { controlTokenKey } from "../control-panel/shell/token-store.js";
import { createTestServices } from "../device-host/services.test-support.js";
import { deviceRegistry } from "../devices/registry.js";
import { FullCatalogues } from "../i18n/catalogues.test-support.js";
import { LandingServicesContext } from "../services/services-context.js";
import { TEST_SESSION_ID } from "../session/fixtures.test-support.js";
import { CreateSessionSection } from "./CreateSessionSection.js";

import type { HttpPost, KeyValueStore } from "../services/app-services.js";

beforeEach(() => {
  window.history.pushState({}, "", "/");
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
});

describe("New training on the landing page", () => {
  it("creates the session with every registered model in allowedDevices", async () => {
    const bodies: unknown[] = [];
    const base = createTestServices({ devices: deviceRegistry });
    const httpPost: HttpPost = (_path, options) => {
      bodies.push(options.body);
      return Promise.resolve({ status: 500, json: () => Promise.resolve({}) });
    };
    const services = { ...base.services, httpPost };
    render(() => <App services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "New training" }));
    await vi.waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toEqual({ allowedDevices: [...DeviceIdSchema.options] });
    // The request names the models of the protocol, which the entry can know without the registry;
    // a new training allows every device of the registry, so the two lists must stay equal.
    expect(deviceRegistry.map((device) => device.manifest.id)).toEqual([...DeviceIdSchema.options]);
  });

  it("AN-07 stores the token in the tab and opens the setup at an address without a fragment", async () => {
    const token = "A".repeat(43);
    const base = createTestServices({ devices: deviceRegistry });
    const httpPost: HttpPost = () =>
      Promise.resolve({
        status: 201,
        json: () =>
          Promise.resolve({
            sessionId: TEST_SESSION_ID,
            sessionCode: "K7M2QX",
            instructorToken: token,
          }),
      });
    const services = { ...base.services, httpPost };
    const pushed: string[] = [];
    const push = window.history.pushState.bind(window.history);
    const spy = vi.spyOn(window.history, "pushState").mockImplementation((state, unused, url) => {
      pushed.push(String(url));
      push(state, unused, url);
    });
    // Only the section and a stand-in for the setup route: the real route is another test's business.
    render(() => (
      <FullCatalogues>
        <LandingServicesContext.Provider value={services}>
          <Router>
            <Route path="/" component={CreateSessionSection} />
            <Route
              path="/control/:sessionId/setup"
              component={() => <div data-testid="setup-route" />}
            />
          </Router>
        </LandingServicesContext.Provider>
      </FullCatalogues>
    ));
    fireEvent.click(await screen.findByRole("button", { name: "New training" }));
    expect(await screen.findByTestId("setup-route")).toBeTruthy();
    spy.mockRestore();
    expect(window.location.pathname).toBe(`/control/${TEST_SESSION_ID}/setup`);
    expect(window.location.hash).toBe("");
    expect(pushed.filter((url) => url.includes("#") || url.includes(token))).toEqual([]);
    expect(base.services.sessionStore.getItem(controlTokenKey(TEST_SESSION_ID))).toBe(token);
    expect(base.services.localStore.getItem(controlTokenKey(TEST_SESSION_ID))).toBeNull();
  });

  it("AN-07 AN-05 falls back to a full page load of the link when the tab storage is blocked, and no history entry holds the token", async () => {
    const token = "B".repeat(43);
    const base = createTestServices({ devices: deviceRegistry });
    const httpPost: HttpPost = () =>
      Promise.resolve({
        status: 201,
        json: () =>
          Promise.resolve({
            sessionId: TEST_SESSION_ID,
            sessionCode: "K7M2QX",
            instructorToken: token,
          }),
      });
    const blocked: KeyValueStore = {
      getItem: () => null,
      setItem: () => {
        throw new Error("The tab storage is blocked");
      },
    };
    const services = { ...base.services, httpPost, sessionStore: blocked };
    const assign = vi.fn<(url: string) => void>();
    // jsdom cannot navigate: the page's `location` is replaced by a stand-in that only records `assign`.
    const { href, origin, pathname, search, hash } = window.location;
    vi.stubGlobal("location", { href, origin, pathname, search, hash, assign });
    const pushState = vi.spyOn(window.history, "pushState");
    render(() => (
      <FullCatalogues>
        <LandingServicesContext.Provider value={services}>
          <Router>
            <Route path="/" component={CreateSessionSection} />
            <Route
              path="/control/:sessionId/setup"
              component={() => <div data-testid="setup-route" />}
            />
          </Router>
        </LandingServicesContext.Provider>
      </FullCatalogues>
    ));
    fireEvent.click(await screen.findByRole("button", { name: "New training" }));
    await vi.waitFor(() => {
      expect(assign).toHaveBeenCalledTimes(1);
    });
    expect(assign).toHaveBeenCalledWith(`/control/${TEST_SESSION_ID}/setup#t=${token}`);
    // The running page never navigated within itself, so its scripts saw no address with the fragment.
    expect(pushState.mock.calls.filter(([, , url]) => String(url).includes("#"))).toEqual([]);
    expect(pushState.mock.calls.filter(([, , url]) => String(url).includes(token))).toEqual([]);
    expect(screen.queryByTestId("setup-route")).toBeNull();
    pushState.mockRestore();
    vi.unstubAllGlobals();
  });
});
