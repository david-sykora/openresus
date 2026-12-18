import { createSignal } from "solid-js";

import type { AnalyticsClientConfig } from "@openresus/protocol";

import { analyticsCandidate } from "./client-config-precheck.js";

import type { HttpGet, KeyValueStore } from "../app-services.js";
import type { AnalyticsEnvironment } from "./analytics-chunk.js";
import type { AnalyticsRuntime, AnalyticsState } from "./analytics-context.js";
import type { AnalyticsGate } from "./analytics-sink.js";

/** The one request an installation without analytics makes about it (AN-04): same origin, no cookies. */
export const CLIENT_CONFIG_PATH = "/api/client-config";

/** The part of the analytics chunk the entry uses. */
export interface AnalyticsChunk {
  /** Validates what the server sent with the protocol schema; `undefined` when it does not match. */
  readonly parseAnalytics: (candidate: unknown) => AnalyticsClientConfig | undefined;
  readonly startAnalytics: (
    config: AnalyticsClientConfig,
    environment: AnalyticsEnvironment,
  ) => AnalyticsRuntime;
}

/** Fetches the analytics chunk; a dynamic `import()`, so the chunk stays out of the entry (AN-04). */
export type ImportAnalyticsChunk = () => Promise<AnalyticsChunk>;

const importAnalyticsChunk: ImportAnalyticsChunk = () => import("./analytics-chunk.js");

/** What {@link createAnalytics} needs from the app. */
export interface AnalyticsDeps {
  /** GET requests to the server the page came from. */
  readonly httpGet: HttpGet;
  /** The browser's local storage, for the refusal of the recording. */
  readonly store: KeyValueStore;
  /** The page; the browser's by default. */
  readonly environment?: Pick<AnalyticsEnvironment, "window" | "document">;
  /** Fetches the analytics chunk; the dynamic import by default. */
  readonly importChunk?: ImportAnalyticsChunk;
  /**
   * The sink of the app, which holds the events of the first moments of the page. It is opened with
   * the sink of the started analytics, and closed when analytics is off or could not start (AE-01).
   */
  readonly gate?: AnalyticsGate;
}

/** The analytics of the app: what the pages read, and the call that starts it. */
export interface Analytics {
  /** What the pages read. */
  readonly state: AnalyticsState;
  /** Asks the server whether analytics is on and, only then, loads and starts it. Runs once. */
  readonly start: () => void;
}

/**
 * What the server's client config says about analytics: the member `analytics` when it passes the
 * cheap check of {@link analyticsCandidate}, otherwise `undefined`. A failed request, an answer that is
 * not 200 and a body of another shape all mean "off" (AN-04). The protocol schema is not
 * imported here, because it would pull the whole REST schema set into the landing entry (LB-06); the
 * analytics chunk validates the candidate with it before anything starts.
 *
 * @param httpGet - GET requests to the server the page came from.
 */
export async function loadAnalyticsCandidate(httpGet: HttpGet): Promise<unknown> {
  try {
    const response = await httpGet(CLIENT_CONFIG_PATH);
    return response.status === 200 ? analyticsCandidate(await response.json()) : undefined;
  } catch {
    // The server cannot be reached, or the answer is not JSON: the page runs without analytics.
    return undefined;
  }
}

/**
 * Builds the analytics of the app (AN-04, AN-05). `start` fetches the client config and, only when it
 * says analytics is on, loads the analytics chunk and starts it. With analytics off nothing else
 * happens: no chunk, no other origin, no storage, no view.
 *
 * @param deps - The services and the page.
 */
export function createAnalytics(deps: AnalyticsDeps): Analytics {
  const [runtime, setRuntime] = createSignal<AnalyticsRuntime | undefined>(undefined);
  let started = false;
  const start = (): void => {
    if (started) {
      return;
    }
    started = true;
    const importChunk = deps.importChunk ?? importAnalyticsChunk;
    const environment = deps.environment ?? { window, document };
    void loadAnalyticsCandidate(deps.httpGet).then(async (candidate) => {
      if (candidate === undefined) {
        deps.gate?.close();
        return;
      }
      try {
        const chunk = await importChunk();
        const config = chunk.parseAnalytics(candidate);
        if (config === undefined) {
          deps.gate?.close();
          return;
        }
        const started = chunk.startAnalytics(config, { ...environment, store: deps.store });
        deps.gate?.open(started.sink);
        setRuntime(started);
      } catch {
        // The chunk could not be loaded (offline, blocked): the page runs without analytics.
        deps.gate?.close();
      }
    });
  };
  return { state: { runtime }, start };
}
