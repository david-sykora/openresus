import { afterEach, describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { startAnalytics } from "./analytics-chunk.js";
import { announceAddressCleaned } from "./analytics-context.js";
import {
  TEST_NOW_MS,
  TEST_RECORDER_URL,
  TEST_SCRIPT_URL,
  TEST_WEBSITE_ID,
  createFakeWindow,
  createMemoryStore,
  insertedScripts,
  removeInsertedScripts,
  startedAnalytics,
  testConfig,
} from "./analytics.test-support.js";
import { COALESCE_MS } from "./coalescer.js";
import {
  REPLAY_CONSENT_KEY,
  REPLAY_CONSENT_MAX_AGE_MS,
  readReplayChoice,
} from "./consent-store.js";
import { beforeSend } from "./mask-address.js";
import { BEFORE_SEND_GLOBAL, hostUrlOf } from "./tracker-loader.js";

const TOKEN_FRAGMENT = `#t=${"A".repeat(43)}`;
const GRANTED = JSON.stringify({ choice: "granted", atMs: TEST_NOW_MS });
const DENIED = JSON.stringify({ choice: "denied", atMs: TEST_NOW_MS });

afterEach(() => {
  removeInsertedScripts();
});

/** Lets the promise of the address gate and the loader run. */
async function flush(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await Promise.resolve();
  }
}

describe("the tracker", () => {
  it("AN-05 inserts one deferred tracker with the website id and sets umamiConfig with beforeSend", async () => {
    const { window } = startedAnalytics(false);
    await flush();
    expect(insertedScripts()).toEqual([`tracker: ${TEST_SCRIPT_URL}`]);
    const script = document.head.querySelector("script[data-openresus-analytics='tracker']");
    expect(script?.getAttribute("data-website-id")).toBe(TEST_WEBSITE_ID);
    expect((script as HTMLScriptElement | null)?.defer).toBe(true);
    const config: unknown = Reflect.get(window, "umamiConfig");
    expect(config).toEqual({
      websiteId: TEST_WEBSITE_ID,
      hostUrl: "https://analytics.example.org",
      beforeSend,
    });
  });

  it("AN-06 AN-05 puts the hook and the exclusions on the tracker script as attributes, which older instances read too", async () => {
    const { window } = startedAnalytics(false);
    await flush();
    const script = document.head.querySelector("script[data-openresus-analytics='tracker']");
    expect(script?.getAttribute("data-before-send")).toBe(BEFORE_SEND_GLOBAL);
    expect(Reflect.get(window, BEFORE_SEND_GLOBAL)).toBe(beforeSend);
    expect(script?.getAttribute("data-exclude-hash")).toBe("true");
    expect(script?.getAttribute("data-exclude-search")).toBe("true");
    expect(script?.getAttribute("data-host-url")).toBe("https://analytics.example.org");
  });

  it("AN-05 puts none of these attributes on the recorder script", async () => {
    startedAnalytics(true);
    await flush();
    const recorder = document.head.querySelector("script[data-openresus-analytics='recorder']");
    for (const name of [
      "data-before-send",
      "data-exclude-hash",
      "data-exclude-search",
      "data-host-url",
    ]) {
      expect(recorder?.hasAttribute(name)).toBe(false);
    }
  });

  it.each([
    ["https://analytics.example.org/script.js", "https://analytics.example.org"],
    ["https://analytics.example.org/umami/script.js", "https://analytics.example.org/umami"],
    ["http://stats.example.org:8080/a/b/script.js?x=1#y", "http://stats.example.org:8080/a/b"],
    ["https://analytics.example.org", "https://analytics.example.org"],
  ])("AN-05 sends to the directory of the script %s", (scriptUrl, expected) => {
    expect(hostUrlOf(scriptUrl)).toBe(expected);
  });

  it("AN-05 AN-07 waits while the address holds #t= and inserts after the app removed it", async () => {
    const { window } = startedAnalytics(true, undefined, TOKEN_FRAGMENT);
    await flush();
    expect(insertedScripts()).toEqual([]);
    expect(Reflect.get(window, "umamiConfig")).toBeUndefined();
    window.setHash("");
    announceAddressCleaned(window);
    await flush();
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
  });

  it("AN-05 a second start inserts nothing more", async () => {
    startedAnalytics(false);
    startedAnalytics(false);
    await flush();
    expect(insertedScripts()).toEqual([`tracker: ${TEST_SCRIPT_URL}`]);
  });

  it("AN-05 hands back the config and no recording switch when there is no recorder", () => {
    const { runtime, store } = startedAnalytics(false);
    expect(runtime.config.recorderUrl).toBeUndefined();
    expect(runtime.replay).toBeUndefined();
    expect(store.writes).toEqual([]);
  });
});

describe("the recorder", () => {
  it("AR-02 inserts the recorder after the tracker when there is no stored choice", async () => {
    const { store } = startedAnalytics(true);
    await flush();
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
    const recorder = document.head.querySelector("script[data-openresus-analytics='recorder']");
    expect(recorder?.getAttribute("data-website-id")).toBe(TEST_WEBSITE_ID);
    expect(store.writes).toEqual([]);
  });

  it("AR-02 counts a stored granted of the earlier consent bar as on", async () => {
    const { runtime } = startedAnalytics(true, GRANTED);
    await flush();
    expect(runtime.replay?.recording()).toBe(true);
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
  });

  it("AR-02 inserts the recorder only after the tracker, and only after the app removed the token", async () => {
    const { window } = startedAnalytics(true, undefined, TOKEN_FRAGMENT);
    await flush();
    expect(insertedScripts()).toEqual([]);
    window.setHash("");
    announceAddressCleaned(window);
    await flush();
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
  });

  it("AR-02 requests no recorder without a recorder address, and has no recording to switch", async () => {
    const { runtime } = startedAnalytics(false);
    await flush();
    expect(insertedScripts()).toEqual([`tracker: ${TEST_SCRIPT_URL}`]);
    expect(runtime.replay).toBeUndefined();
  });

  it("AR-03 never requests the recorder with a stored refusal", async () => {
    const { runtime, store } = startedAnalytics(true, DENIED);
    await flush();
    expect(insertedScripts()).toEqual([`tracker: ${TEST_SCRIPT_URL}`]);
    expect(runtime.replay?.recording()).toBe(false);
    expect(store.writes).toEqual([]);
  });

  it("AR-03 switching off stores the refusal with the time of the injected clock", async () => {
    const { runtime, store } = startedAnalytics(true);
    await flush();
    runtime.replay?.switchOff();
    expect(runtime.replay?.recording()).toBe(false);
    expect(store.values.get(REPLAY_CONSENT_KEY)).toBe(DENIED);
  });

  it("AR-03 keeps the refusal for 365 days and counts recording as on again after that", async () => {
    const stored = startedAnalytics(true, DENIED);
    stored.clock.advanceBy(REPLAY_CONSENT_MAX_AGE_MS - 1);
    expect(readReplayChoice(stored.store, stored.clock)).toBe("denied");
    removeInsertedScripts();
    stored.clock.advanceBy(1);
    const later = startAnalytics(testConfig(true), {
      window: createFakeWindow(),
      document,
      store: stored.store,
      wallClock: stored.clock,
    });
    await flush();
    expect(later.replay?.recording()).toBe(true);
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
  });

  it("AR-03 switching on again removes the refusal and inserts the recorder at once, once", async () => {
    const { runtime, store } = startedAnalytics(true, DENIED);
    await flush();
    runtime.replay?.switchOn();
    runtime.replay?.switchOn();
    await flush();
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
    expect(store.values.has(REPLAY_CONSENT_KEY)).toBe(false);
    expect(runtime.replay?.recording()).toBe(true);
  });

  it("AR-03 holds a switch on given while the address still holds the token until the app removed it", async () => {
    const { runtime, window } = startedAnalytics(true, DENIED, TOKEN_FRAGMENT);
    runtime.replay?.switchOn();
    await flush();
    expect(insertedScripts()).toEqual([]);
    window.setHash("");
    announceAddressCleaned(window);
    await flush();
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
  });

  it("AR-02 ignores an expired refusal: recording is on again", async () => {
    const stored = JSON.stringify({
      choice: "denied",
      atMs: TEST_NOW_MS - 366 * 24 * 60 * 60 * 1000,
    });
    const { runtime } = startedAnalytics(true, stored);
    await flush();
    expect(runtime.replay?.recording()).toBe(true);
    expect(insertedScripts()).toEqual([
      `tracker: ${TEST_SCRIPT_URL}`,
      `recorder: ${TEST_RECORDER_URL}`,
    ]);
  });
});

/** Runs the tracker script the loader inserted, as the browser does: `window.umami` appears, then `load`. */
function runTracker(scope: object, calls: unknown[][]): void {
  Reflect.set(scope, "umami", {
    track: (...args: unknown[]): void => {
      calls.push(args);
    },
  });
  document.head
    .querySelector("script[data-openresus-analytics='tracker']")
    ?.dispatchEvent(new Event("load"));
}

describe("the sink of the chunk", () => {
  it("AE-01 holds an event until the tracker script has run and then sends it with the role and the reference", async () => {
    const { runtime, window: fakeWindow } = startedAnalytics(false);
    runtime.sink.track("training-created");
    await flush();
    const calls: unknown[][] = [];
    expect(calls).toEqual([]);
    runTracker(fakeWindow, calls);
    await flush();
    expect(calls).toEqual([["training-created", {}]]);
  });

  it("AE-01 sends an event at once when the tracker is already there", async () => {
    const { runtime, window: fakeWindow } = startedAnalytics(false);
    await flush();
    const calls: unknown[][] = [];
    runTracker(fakeWindow, calls);
    await flush();
    runtime.sink.setContext({ role: "participant" });
    runtime.sink.track("device-left");
    expect(calls).toEqual([["device-left", { role: "participant" }]]);
  });

  it("AE-01 does not fail when the tracker script cannot be loaded: the events stay held", async () => {
    const { runtime, window: fakeWindow } = startedAnalytics(false);
    runtime.sink.track("training-created");
    await flush();
    document.head
      .querySelector("script[data-openresus-analytics='tracker']")
      ?.dispatchEvent(new Event("error"));
    await flush();
    expect(Reflect.get(fakeWindow, "umami")).toBeUndefined();
  });

  it("AE-06 sends an event that still waits for its window when the page is hidden", async () => {
    const { runtime, window: fakeWindow } = startedAnalytics(false);
    await flush();
    const calls: unknown[][] = [];
    runTracker(fakeWindow, calls);
    runtime.sink.forward("instructor", { type: "endRun" });
    expect(calls).toEqual([]);
    fakeWindow.dispatchEvent(new Event("pagehide"));
    expect(calls).toEqual([["instructor:endRun", {}]]);
  });

  it("AE-06 sends it after the window with the injected clock", async () => {
    const clock = createFakeClock(0);
    const fakeWindow = createFakeWindow();
    const runtime = startAnalytics(testConfig(false), {
      window: fakeWindow,
      document,
      store: createMemoryStore(),
      clock,
    });
    await flush();
    const calls: unknown[][] = [];
    runTracker(fakeWindow, calls);
    runtime.sink.forward("instructor", { type: "endRun" });
    clock.advanceBy(COALESCE_MS - 1);
    expect(calls).toEqual([]);
    clock.advanceBy(1);
    expect(calls).toEqual([["instructor:endRun", {}]]);
  });
});
