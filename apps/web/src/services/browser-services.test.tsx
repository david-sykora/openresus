import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { createTestServices } from "../device-host/services.test-support.js";
import { deviceRegistry } from "../devices/registry.js";
import { CLIENT_ID_STORAGE_KEY } from "../session/client-id.js";
import { createLandingServices } from "./browser-landing-services.js";
import { createBrowserServices } from "./browser-services.js";
import { ServicesContext, ServicesError, useServices } from "./services-context.js";

import type { AppServices, MediaQueryChange } from "./app-services.js";
import type { Component } from "solid-js";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sessionStorage.clear();
  localStorage.clear();
});

describe("browser services", () => {
  it("LB-05 gives the landing page only the small services, and the routes those and the heavy ones", () => {
    const landing = createLandingServices();
    expect(Object.keys(landing).sort()).toEqual([
      "analytics",
      "httpGet",
      "httpPost",
      "localStore",
      "logger",
      "matchMedia",
      "sessionStore",
      "writeClipboard",
    ]);
    const routes = createBrowserServices(landing);
    expect(routes.httpPost).toBe(landing.httpPost);
    expect(routes.analytics).toBe(landing.analytics);
    expect(Object.keys(routes).sort()).toEqual([
      "analytics",
      "clock",
      "createAudioService",
      "createSocket",
      "devices",
      "httpGet",
      "httpPost",
      "loadClientId",
      "localStore",
      "logger",
      "matchMedia",
      "sessionStore",
      "writeClipboard",
    ]);
  });

  it("offers the registry of the app as its devices", () => {
    expect(createBrowserServices().devices).toBe(deviceRegistry);
  });

  it("sends POST requests as JSON", async () => {
    const answer = new Response(JSON.stringify({ ok: true }), { status: 201 });
    const fetchStub = vi.fn<(path: string, init: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(answer),
    );
    vi.stubGlobal("fetch", fetchStub);
    const response = await createBrowserServices().httpPost("/api/sessions", {
      body: { allowedDevices: ["monitor-l15"] },
    });
    expect(fetchStub).toHaveBeenCalledWith("/api/sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ allowedDevices: ["monitor-l15"] }),
    });
    expect(response.status).toBe(201);
  });

  it("sends GET requests with fetch", async () => {
    const answer = new Response(JSON.stringify({ ok: true }), { status: 200 });
    const fetchStub = vi.fn<(path: string) => Promise<Response>>(() => Promise.resolve(answer));
    vi.stubGlobal("fetch", fetchStub);
    const response = await createBrowserServices().httpGet("/api/sessions/AB3K9Q/public");
    expect(fetchStub).toHaveBeenCalledWith("/api/sessions/AB3K9Q/public");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
  });

  it("answers a media query with the window's matchMedia and reports changes", () => {
    const listeners: (() => void)[] = [];
    const media = {
      matches: true,
      addEventListener: (_type: string, listener: () => void): void => {
        listeners.push(listener);
      },
      removeEventListener: (_type: string, listener: () => void): void => {
        listeners.splice(listeners.indexOf(listener), 1);
      },
    };
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => media),
    );
    const query = createBrowserServices().matchMedia("(prefers-color-scheme: light)");
    expect(query.matches).toBe(true);
    const seen: boolean[] = [];
    const listener = (event: MediaQueryChange): void => {
      seen.push(event.matches);
    };
    query.addEventListener("change", listener);
    media.matches = false;
    for (const notify of [...listeners]) {
      notify();
    }
    expect(seen).toEqual([false]);
    query.removeEventListener("change", listener);
    expect(listeners).toHaveLength(0);
  });

  it("matches nothing where the environment has no matchMedia", () => {
    const query = createBrowserServices().matchMedia("(prefers-color-scheme: light)");
    expect(query.matches).toBe(false);
    const listener = (): void => undefined;
    query.addEventListener("change", listener);
    query.removeEventListener("change", listener);
    expect(query.matches).toBe(false);
  });

  it("keeps the client ID of the tab in session storage", () => {
    const services = createBrowserServices();
    const first = services.loadClientId();
    expect(sessionStorage.getItem(CLIENT_ID_STORAGE_KEY)).toBe(first);
    expect(services.loadClientId()).toBe(first);
  });

  it("deletes a key of the local store", () => {
    const store = createBrowserServices().localStore;
    store.setItem("openresus.test-key", "1");
    store.removeItem?.("openresus.test-key");
    expect(localStorage.getItem("openresus.test-key")).toBeNull();
  });

  it("makes a client ID in a context without crypto.randomUUID", () => {
    const real = crypto;
    vi.stubGlobal("crypto", {
      getRandomValues: (target: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> =>
        real.getRandomValues(target),
    });

    const id = createBrowserServices().loadClientId();

    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
  });

  it("creates a socket that has not connected yet", () => {
    const socket = createBrowserServices().createSocket();
    expect(typeof socket.connect).toBe("function");
    socket.disconnect();
  });

  it("creates a locked audio service on the given clock", () => {
    const audio = createBrowserServices().createAudioService(createFakeClock(0));
    expect(audio.isUnlocked).toBe(false);
  });

  it("uses the system clock", () => {
    expect(Number.isFinite(createBrowserServices().clock.now())).toBe(true);
  });
});

describe("services context", () => {
  let seen: AppServices | undefined;
  const Probe: Component = () => {
    seen = useServices();
    return null;
  };

  afterEach(() => {
    seen = undefined;
  });

  it("LB-01 throws a ServicesError for a component without a provider", () => {
    expect(() => render(() => <Probe />)).toThrow(ServicesError);
  });

  it("provides the services of the nearest provider", () => {
    const { services } = createTestServices();
    render(() => (
      <ServicesContext.Provider value={services}>
        <Probe />
      </ServicesContext.Provider>
    ));
    expect(seen).toBe(services);
  });
});
