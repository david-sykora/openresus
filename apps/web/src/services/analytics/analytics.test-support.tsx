import type { WallClock } from "@openresus/kernel";
import type { AnalyticsClientConfig } from "@openresus/protocol";

import { startAnalytics } from "./analytics-chunk.js";
import { ANALYTICS_OFF, AnalyticsContext } from "./analytics-context.js";

import type { KeyValueStore } from "../app-services.js";
import type { AddressGateWindow, AnalyticsRuntime } from "./analytics-context.js";
import type { JSX } from "solid-js";

/** The website id of the tests: a placeholder, not a real site. */
export const TEST_WEBSITE_ID = "9b2a7a40-2f3e-4e7b-8a52-6f1c0c0d9e11";

/** The scripts of the tests: placeholder addresses on a reserved domain. */
export const TEST_SCRIPT_URL = "https://analytics.example.org/script.js";
export const TEST_RECORDER_URL = "https://analytics.example.org/recorder.js";

/** A start of the wall clock for the tests: 2026-12-14T10:00:00Z. */
export const TEST_NOW_MS = Date.UTC(2026, 11, 14, 10);

/** The client config of a server with analytics on, with or without a recorder. */
export function testConfig(withRecorder: boolean): AnalyticsClientConfig {
  return {
    provider: "umami",
    scriptUrl: TEST_SCRIPT_URL,
    websiteId: TEST_WEBSITE_ID,
    ...(withRecorder ? { recorderUrl: TEST_RECORDER_URL } : {}),
  };
}

/** A window whose address and events a test controls. */
export interface FakeWindow extends AddressGateWindow {
  /** The address fragment; a test changes it to simulate the app removing the token. */
  hash: string;
  /** Changes the fragment the way the app does, without an event of the browser. */
  setHash(hash: string): void;
}

/** A fake window with `hash` as its address fragment. */
export function createFakeWindow(hash = ""): FakeWindow {
  const target = new EventTarget();
  const listeners = new Map<() => void, EventListener>();
  const fake: FakeWindow = {
    hash,
    location: {
      get hash(): string {
        return fake.hash;
      },
    },
    setHash(next: string): void {
      fake.hash = next;
    },
    addEventListener(type: string, listener: () => void): void {
      const wrapped: EventListener = () => {
        listener();
      };
      listeners.set(listener, wrapped);
      target.addEventListener(type, wrapped);
    },
    removeEventListener(type: string, listener: () => void): void {
      const wrapped = listeners.get(listener);
      if (wrapped !== undefined) {
        target.removeEventListener(type, wrapped);
      }
    },
    dispatchEvent(event: Event): boolean {
      return target.dispatchEvent(event);
    },
  };
  return fake;
}

/** A store held in memory, with a record of what was written. */
export interface MemoryStore extends KeyValueStore {
  readonly values: Map<string, string>;
  readonly writes: string[];
  /** Makes every read and write throw, like a blocked storage. */
  blocked: boolean;
}

/** An empty in-memory store. */
export function createMemoryStore(): MemoryStore {
  const store: MemoryStore = {
    values: new Map<string, string>(),
    writes: [],
    blocked: false,
    getItem(key: string): string | null {
      if (store.blocked) {
        throw new Error("blocked");
      }
      return store.values.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      if (store.blocked) {
        throw new Error("blocked");
      }
      store.writes.push(key);
      store.values.set(key, value);
    },
    removeItem(key: string): void {
      if (store.blocked) {
        throw new Error("blocked");
      }
      store.values.delete(key);
    },
  };
  return store;
}

/** A wall clock a test moves by hand. */
export interface MovableWallClock extends WallClock {
  advanceBy(ms: number): void;
}

/** A wall clock that starts at `startMs`. */
export function createMovableWallClock(startMs = TEST_NOW_MS): MovableWallClock {
  let now = startMs;
  return {
    nowEpochMs: (): number => now,
    nowIso: (): string => new Date(now).toISOString(),
    advanceBy: (ms: number): void => {
      now += ms;
    },
  };
}

/** The scripts the loader put into the document, in order, as `role: address`. */
export function insertedScripts(): readonly string[] {
  return [...document.head.querySelectorAll("script[data-openresus-analytics]")].map(
    (script) =>
      `${script.getAttribute("data-openresus-analytics") ?? ""}: ${script.getAttribute("src") ?? ""}`,
  );
}

/** Removes the scripts the loader inserted. */
export function removeInsertedScripts(): void {
  for (const script of document.head.querySelectorAll("script[data-openresus-analytics]")) {
    script.remove();
  }
}

/** What {@link startedAnalytics} was given and what it made. */
export interface StartedAnalytics {
  readonly runtime: AnalyticsRuntime;
  readonly window: FakeWindow;
  readonly store: MemoryStore;
  readonly clock: MovableWallClock;
}

/** Starts analytics on a fake page; the scripts go into the test document. */
export function startedAnalytics(
  withRecorder: boolean,
  stored?: string,
  hash = "",
): StartedAnalytics {
  const fakeWindow = createFakeWindow(hash);
  const store = createMemoryStore();
  if (stored !== undefined) {
    store.values.set("openresus.analytics.replayConsent.v1", stored);
  }
  const clock = createMovableWallClock();
  const runtime = startAnalytics(testConfig(withRecorder), {
    window: fakeWindow,
    document,
    store,
    wallClock: clock,
  });
  return { runtime, window: fakeWindow, store, clock };
}

/** Provides `runtime` (or analytics off) to `children`. */
export function withAnalytics(
  runtime: AnalyticsRuntime | undefined,
  children: () => JSX.Element,
): JSX.Element {
  return (
    <AnalyticsContext.Provider
      value={runtime === undefined ? ANALYTICS_OFF : { runtime: () => runtime }}
    >
      {children()}
    </AnalyticsContext.Provider>
  );
}
