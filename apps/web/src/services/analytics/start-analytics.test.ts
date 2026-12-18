import { afterEach, describe, expect, it, vi } from "vitest";

import { parseAnalytics } from "./analytics-chunk.js";
import { createAnalyticsGate } from "./analytics-sink.js";
import {
  createFakeWindow,
  createMemoryStore,
  removeInsertedScripts,
  startedAnalytics,
} from "./analytics.test-support.js";
import { createRecordingSink } from "./recording-sink.test-support.js";
import { CLIENT_CONFIG_PATH, createAnalytics, loadAnalyticsCandidate } from "./start-analytics.js";

import type { HttpGet, HttpResponse } from "../app-services.js";
import type { AnalyticsChunk, ImportAnalyticsChunk } from "./start-analytics.js";

afterEach(() => {
  removeInsertedScripts();
});

const ON_BODY = {
  analytics: {
    provider: "umami",
    scriptUrl: "https://analytics.example.org/script.js",
    websiteId: "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11",
  },
};

function answer(status: number, body: unknown): HttpResponse {
  return { status, json: () => Promise.resolve(body) };
}

function failingJson(): HttpResponse {
  return { status: 200, json: () => Promise.reject(new Error("not JSON")) };
}

async function flush(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) {
    await Promise.resolve();
  }
}

interface FakeChunk {
  readonly chunk: AnalyticsChunk;
  readonly started: string[];
}

interface Setup {
  readonly analytics: ReturnType<typeof createAnalytics>;
  readonly importChunk: ReturnType<typeof vi.fn<ImportAnalyticsChunk>>;
  readonly started: string[];
  readonly store: ReturnType<typeof createMemoryStore>;
}

/** A chunk that records how it was started. */
function fakeChunk(): FakeChunk {
  const started: string[] = [];
  const chunk: AnalyticsChunk = {
    parseAnalytics,
    startAnalytics: (config, environment) => {
      started.push(config.scriptUrl);
      return startedAnalytics(false, undefined, environment.window.location.hash).runtime;
    },
  };
  return { chunk, started };
}

function setup(httpGet: HttpGet): Setup {
  const { chunk, started } = fakeChunk();
  const importChunk = vi.fn<ImportAnalyticsChunk>(() => Promise.resolve(chunk));
  const store = createMemoryStore();
  const analytics = createAnalytics({
    httpGet,
    store,
    environment: { window: createFakeWindow(), document },
    importChunk,
  });
  return { analytics, importChunk, started, store };
}

describe("loadAnalyticsCandidate", () => {
  it("AN-04 asks the server's own client config path and returns the configuration when on", async () => {
    const httpGet = vi.fn<HttpGet>(() => Promise.resolve(answer(200, ON_BODY)));
    expect(await loadAnalyticsCandidate(httpGet)).toEqual(ON_BODY.analytics);
    expect(httpGet).toHaveBeenCalledWith(CLIENT_CONFIG_PATH);
    expect(CLIENT_CONFIG_PATH).toBe("/api/client-config");
  });

  it("AN-04 returns nothing when the server says off", async () => {
    expect(
      await loadAnalyticsCandidate(() => Promise.resolve(answer(200, { analytics: null }))),
    ).toBe(undefined);
  });

  it.each([
    ["a status other than 200", answer(503, ON_BODY)],
    ["an unknown field", answer(200, { analytics: null, extra: 1 })],
    ["a body that is not an object", answer(200, "on")],
    ["analytics of another shape", answer(200, { analytics: { provider: "umami" } })],
    [
      "a script address that is not http",
      answer(200, { analytics: { ...ON_BODY.analytics, scriptUrl: "javascript:alert(1)" } }),
    ],
    ["a body that is not JSON", failingJson()],
  ])("AN-04 treats %s as off", async (_label, response) => {
    expect(await loadAnalyticsCandidate(() => Promise.resolve(response))).toBeUndefined();
  });

  it("AN-04 treats a request that fails as off, whether it rejects or throws", async () => {
    expect(
      await loadAnalyticsCandidate(() => Promise.reject(new Error("offline"))),
    ).toBeUndefined();
    expect(
      await loadAnalyticsCandidate(() => {
        throw new Error("no network");
      }),
    ).toBeUndefined();
  });
});

describe("createAnalytics", () => {
  it("AN-04 off: loads no chunk, writes nothing and shows nothing", async () => {
    const { analytics, importChunk, store } = setup(() =>
      Promise.resolve(answer(200, { analytics: null })),
    );
    analytics.start();
    await flush();
    expect(importChunk).not.toHaveBeenCalled();
    expect(store.writes).toEqual([]);
    expect(analytics.state.runtime()).toBeUndefined();
  });

  it.each([
    ["a failed request", (): Promise<HttpResponse> => Promise.reject(new Error("offline"))],
    [
      "an invalid body",
      (): Promise<HttpResponse> => Promise.resolve(answer(200, { analytics: 3 })),
    ],
    ["a server error", (): Promise<HttpResponse> => Promise.resolve(answer(500, {}))],
  ])("AN-04 %s: loads no chunk, writes nothing and shows nothing", async (_label, httpGet) => {
    const { analytics, importChunk, store } = setup(httpGet);
    analytics.start();
    await flush();
    expect(importChunk).not.toHaveBeenCalled();
    expect(store.writes).toEqual([]);
    expect(analytics.state.runtime()).toBeUndefined();
  });

  it("AN-05 on: loads the chunk once and starts it with the config", async () => {
    const { analytics, importChunk, started } = setup(() => Promise.resolve(answer(200, ON_BODY)));
    expect(analytics.state.runtime()).toBeUndefined();
    analytics.start();
    analytics.start();
    await flush();
    expect(importChunk).toHaveBeenCalledTimes(1);
    expect(started).toEqual([ON_BODY.analytics.scriptUrl]);
    expect(analytics.state.runtime()).toBeDefined();
  });

  it("AN-04 asks the server only once however often it is started", async () => {
    const httpGet = vi.fn<HttpGet>(() => Promise.resolve(answer(200, { analytics: null })));
    const { analytics } = setup(httpGet);
    analytics.start();
    analytics.start();
    await flush();
    expect(httpGet).toHaveBeenCalledTimes(1);
  });

  it("AN-04 runs without analytics when the chunk cannot be loaded", async () => {
    const importChunk: ImportAnalyticsChunk = () => Promise.reject(new Error("blocked"));
    const analytics = createAnalytics({
      httpGet: () => Promise.resolve(answer(200, ON_BODY)),
      store: createMemoryStore(),
      environment: { window: createFakeWindow(), document },
      importChunk,
    });
    analytics.start();
    await flush();
    expect(analytics.state.runtime()).toBeUndefined();
  });
});

describe("createAnalytics and the sink of the app", () => {
  /** Starts analytics with a gate that already holds an event of the first moments of the page. */
  async function startedWithGate(
    httpGet: HttpGet,
    importChunk?: ImportAnalyticsChunk,
  ): Promise<ReturnType<typeof createAnalyticsGate>> {
    const gate = createAnalyticsGate();
    gate.track("device-joined");
    const chunk = fakeChunk().chunk;
    const analytics = createAnalytics({
      httpGet,
      store: createMemoryStore(),
      environment: { window: createFakeWindow(), document },
      importChunk: importChunk ?? ((): Promise<AnalyticsChunk> => Promise.resolve(chunk)),
      gate,
    });
    analytics.start();
    await flush();
    return gate;
  }

  it("AE-01 on: opens the gate with the sink of the started analytics and hands it what was held", async () => {
    const { chunk } = fakeChunk();
    const recording = createRecordingSink();
    const gate = createAnalyticsGate();
    gate.track("device-joined");
    const analytics = createAnalytics({
      httpGet: () => Promise.resolve(answer(200, ON_BODY)),
      store: createMemoryStore(),
      environment: { window: createFakeWindow(), document },
      importChunk: () =>
        Promise.resolve({
          ...chunk,
          startAnalytics: (config, environment) => {
            const started = chunk.startAnalytics(config, environment);
            return { ...started, sink: recording };
          },
        }),
      gate,
    });
    analytics.start();
    await flush();
    expect(recording.eventNames()).toEqual(["device-joined"]);
    gate.track("later");
    expect(recording.eventNames()).toEqual(["device-joined", "later"]);
  });

  it.each<readonly [string, HttpGet]>([
    [
      "the server says off",
      (): Promise<HttpResponse> => Promise.resolve(answer(200, { analytics: null })),
    ],
    ["the request fails", (): Promise<HttpResponse> => Promise.reject(new Error("offline"))],
    [
      "the answer has the shape but not the schema",
      (): Promise<HttpResponse> =>
        Promise.resolve(
          answer(200, { analytics: { ...ON_BODY.analytics, websiteId: "not-a-uuid" } }),
        ),
    ],
  ])("AE-01 off: closes the gate when %s, so nothing is kept or sent", async (_label, httpGet) => {
    const gate = await startedWithGate(httpGet);
    const recording = createRecordingSink();
    gate.open(recording);
    gate.track("later");
    expect(recording.calls).toEqual([]);
  });

  it("AE-01 off: closes the gate when the chunk cannot be loaded", async () => {
    const gate = await startedWithGate(
      () => Promise.resolve(answer(200, ON_BODY)),
      () => Promise.reject(new Error("blocked")),
    );
    const recording = createRecordingSink();
    gate.open(recording);
    expect(recording.calls).toEqual([]);
  });
});
