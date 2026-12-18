import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { App } from "../../App.js";
import { createTestDevice } from "../../device-host/device.test-support.js";
import { createTestServices } from "../../device-host/services.test-support.js";
import {
  ROUTE_PRELOAD_TIMEOUT_MS,
  preloadCatalogues,
  routeLoaded,
} from "../../routes/route.test-support.js";
import { parseAnalytics, startAnalytics } from "./analytics-chunk.js";
import {
  TEST_NOW_MS,
  createMovableWallClock,
  insertedScripts,
  removeInsertedScripts,
} from "./analytics.test-support.js";
import { REPLAY_CONSENT_KEY, readReplayChoice } from "./consent-store.js";

import type { TestServices } from "../../device-host/services.test-support.js";
import type { HttpGet } from "../app-services.js";
import type { AnalyticsChunk, ImportAnalyticsChunk } from "./start-analytics.js";

const ON_BODY = {
  analytics: {
    provider: "umami",
    scriptUrl: "https://analytics.example.org/script.js",
    websiteId: "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11",
  },
};
const ON_WITH_RECORDER = {
  analytics: { ...ON_BODY.analytics, recorderUrl: "https://analytics.example.org/recorder.js" },
};
const GRANTED = JSON.stringify({ choice: "granted", atMs: TEST_NOW_MS });

beforeAll(async () => {
  await import("../../device-host/DevicePickerPage.js");
  await preloadCatalogues();
}, ROUTE_PRELOAD_TIMEOUT_MS);

beforeEach(() => {
  window.history.pushState({}, "", "/");
  Element.prototype.scrollIntoView = (): void => undefined;
});

afterEach(() => {
  cleanup();
  removeInsertedScripts();
  vi.restoreAllMocks();
  Reflect.deleteProperty(window, "umamiConfig");
});

function configGet(body: unknown, requests: string[]): HttpGet {
  return (path) => {
    requests.push(path);
    return Promise.resolve({ status: 200, json: () => Promise.resolve(body) });
  };
}

/** The real chunk on a fixed wall clock, counted: how many times the entry asked for it. */
function countingImport(loads: string[]): ImportAnalyticsChunk {
  const clock = createMovableWallClock();
  const chunk: AnalyticsChunk = {
    parseAnalytics,
    startAnalytics: (config, environment) =>
      startAnalytics(config, { ...environment, wallClock: clock }),
  };
  return () => {
    loads.push("chunk");
    return Promise.resolve(chunk);
  };
}

interface Visit {
  readonly requests: string[];
  readonly loads: string[];
  readonly services: TestServices;
}

function open(body: unknown, stored?: string): Visit {
  const requests: string[] = [];
  const loads: string[] = [];
  const services = createTestServices();
  if (stored !== undefined) {
    services.services.localStore.setItem(REPLAY_CONSENT_KEY, stored);
  }
  render(() => (
    <App
      services={services.services}
      analytics={{ httpGet: configGet(body, requests), importChunk: countingImport(loads) }}
    />
  ));
  return { requests, loads, services };
}

async function flush(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

async function openAbout(): Promise<void> {
  fireEvent.click(await screen.findByRole("button", { name: "About" }));
}

describe("analytics in the app", () => {
  it("AN-04 off: the only request is the client config, no chunk, no About line, nothing stored", async () => {
    const { requests, loads, services } = open({ analytics: null });
    await flush();
    expect(requests).toEqual(["/api/client-config"]);
    expect(loads).toEqual([]);
    await openAbout();
    expect(
      screen.queryByText("This instance measures visits and the use of the app (no cookies)."),
    ).toBeNull();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(services.services.localStore.getItem(REPLAY_CONSENT_KEY)).toBeNull();
    expect(insertedScripts()).toEqual([]);
  });

  it("AN-04 an app given its own services and no analytics option never asks the server", async () => {
    const services = createTestServices();
    const asked: string[] = [];
    render(() => (
      <App
        services={{
          ...services.services,
          httpGet: (path) => {
            asked.push(path);
            return services.services.httpGet(path);
          },
        }}
      />
    ));
    await flush();
    expect(asked).toEqual([]);
  });

  it("AN-05 AN-10 on without a recorder: one tracker, the About line and no switch", async () => {
    const { requests, loads } = open(ON_BODY);
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual(["tracker: https://analytics.example.org/script.js"]);
    });
    expect(requests).toEqual(["/api/client-config"]);
    expect(loads).toEqual(["chunk"]);
    await openAbout();
    expect(
      await screen.findByText("This instance measures visits and the use of the app (no cookies)."),
    ).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("AN-10 puts the About line below the version line", async () => {
    open(ON_BODY);
    await openAbout();
    await screen.findByText("This instance measures visits and the use of the app (no cookies).");
    const lines = [...document.querySelectorAll("dialog p")].map((line) => line.textContent);
    expect(lines.slice(0, 3)).toEqual([
      "OpenResus",
      "Version 0.0.0",
      "This instance measures visits and the use of the app (no cookies).",
    ]);
  });

  it("AR-01 AR-02 with a recorder the landing page shows no bar and records at once, without any choice", async () => {
    const { services } = open(ON_WITH_RECORDER);
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual([
        "tracker: https://analytics.example.org/script.js",
        "recorder: https://analytics.example.org/recorder.js",
      ]);
    });
    expect(screen.queryByRole("region", { name: "Screen recording consent" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Allow recording" })).toBeNull();
    expect(services.services.localStore.getItem(REPLAY_CONSENT_KEY)).toBeNull();
  });

  it("AR-03 switching the recording off in About stores the refusal and the recorder is not requested after a reload", async () => {
    const { services } = open(ON_WITH_RECORDER);
    await openAbout();
    const toggle = await screen.findByRole("switch", { name: "Screen recording" });
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(toggle);
    expect(readReplayChoice(services.services.localStore, createMovableWallClock())).toBe("denied");
    cleanup();
    removeInsertedScripts();
    Reflect.deleteProperty(window, "umamiConfig");
    render(() => (
      <App
        services={services.services}
        analytics={{ httpGet: configGet(ON_WITH_RECORDER, []), importChunk: countingImport([]) }}
      />
    ));
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual(["tracker: https://analytics.example.org/script.js"]);
    });
  });

  it("AR-02 a stored grant of the earlier consent bar counts as on and loads the recorder after the tracker", async () => {
    open(ON_WITH_RECORDER, GRANTED);
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual([
        "tracker: https://analytics.example.org/script.js",
        "recorder: https://analytics.example.org/recorder.js",
      ]);
    });
    await openAbout();
    expect(
      (await screen.findByRole("switch", { name: "Screen recording" })).getAttribute(
        "aria-checked",
      ),
    ).toBe("true");
  });

  it("AR-03 a stored refusal requests no recorder, and About shows the switch off", async () => {
    open(ON_WITH_RECORDER, JSON.stringify({ choice: "denied", atMs: TEST_NOW_MS }));
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual(["tracker: https://analytics.example.org/script.js"]);
    });
    await openAbout();
    expect(
      (await screen.findByRole("switch", { name: "Screen recording" })).getAttribute(
        "aria-checked",
      ),
    ).toBe("false");
  });

  it("AR-02 device pages record too, without a stored choice and without a bar", async () => {
    window.history.pushState({}, "", "/d/AB3K9Q");
    const services = createTestServices({ devices: [createTestDevice().definition] });
    render(() => (
      <App
        services={services.services}
        analytics={{
          httpGet: configGet(ON_WITH_RECORDER, []),
          importChunk: countingImport([]),
        }}
      />
    ));
    await routeLoaded();
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual([
        "tracker: https://analytics.example.org/script.js",
        "recorder: https://analytics.example.org/recorder.js",
      ]);
    });
    expect(screen.queryByRole("region", { name: "Screen recording consent" })).toBeNull();
    expect(services.services.localStore.getItem(REPLAY_CONSENT_KEY)).toBeNull();
  });

  it("AR-03 a device page with a stored refusal requests the tracker only", async () => {
    window.history.pushState({}, "", "/d/AB3K9Q");
    const services = createTestServices({ devices: [createTestDevice().definition] });
    services.services.localStore.setItem(
      REPLAY_CONSENT_KEY,
      JSON.stringify({ choice: "denied", atMs: TEST_NOW_MS }),
    );
    render(() => (
      <App
        services={services.services}
        analytics={{
          httpGet: configGet(ON_WITH_RECORDER, []),
          importChunk: countingImport([]),
        }}
      />
    ));
    await routeLoaded();
    await vi.waitFor(() => {
      expect(insertedScripts()).toEqual(["tracker: https://analytics.example.org/script.js"]);
    });
  });
});
