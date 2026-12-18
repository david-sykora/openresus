import type { AudioService, AnyDeviceDefinition } from "@openresus/device-sdk";
import type { Clock } from "@openresus/kernel";
import type { ClientId } from "@openresus/protocol";

import type { SessionLogger } from "../session/session-logger.js";
import type { SessionSocket } from "../session/session-socket.js";
import type { AnalyticsGate } from "./analytics/analytics-sink.js";

/** The part of a `fetch` response that the app reads. */
export interface HttpResponse {
  /** HTTP status code. */
  readonly status: number;
  /** The body parsed as JSON; rejects when it is not JSON. */
  json(): Promise<unknown>;
}

/** Extra fields of a GET request. The instructor token travels only in `headers`. */
export interface HttpGetOptions {
  /** Request headers. Never logged. */
  readonly headers: Readonly<Record<string, string>>;
}

/** Sends a GET request to a path of the server the page came from. */
export type HttpGet = (path: string, options?: HttpGetOptions) => Promise<HttpResponse>;

/** Extra fields of a POST request. The body is sent as JSON. */
export interface HttpPostOptions {
  /** Request headers. Never logged. */
  readonly headers?: Readonly<Record<string, string>>;
  /** JSON body. */
  readonly body: unknown;
}

/** Sends a POST request to a path of the server the page came from. */
export type HttpPost = (path: string, options: HttpPostOptions) => Promise<HttpResponse>;

/** The change event of {@link MediaQuery}. */
export interface MediaQueryChange {
  /** Whether the query matches after the change. */
  readonly matches: boolean;
}

/**
 * The part of `matchMedia` the app uses. Tests supply a fake so a component
 * can be told that a breakpoint matches.
 */
export interface MediaQuery {
  /** Whether the query matches now. */
  readonly matches: boolean;
  /** Subscribes to changes. Only the `change` event is used. */
  addEventListener(type: "change", listener: (event: MediaQueryChange) => void): void;
  /** Removes a listener added with `addEventListener`. */
  removeEventListener(type: "change", listener: (event: MediaQueryChange) => void): void;
}

/** A small key/value store. The browser implementation is `localStorage`. */
export interface KeyValueStore {
  /** @returns The stored text, or `null` when the key is absent. */
  getItem(key: string): string | null;
  /** Stores `value` under `key`, replacing a previous value. */
  setItem(key: string, value: string): void;
  /** Deletes `key`. Absent in stores that cannot delete (some test fakes). */
  removeItem?(key: string): void;
}

/**
 * What the landing page needs from the outside world: the REST API, the clipboard, media queries and
 * the stored choices. Its implementation in the browser is small, so the landing page loads no device,
 * socket or audio code (LB-05).
 */
export interface LandingServices {
  /** GET requests to the REST API. */
  readonly httpGet: HttpGet;
  /** POST requests to the REST API. The body is JSON. */
  readonly httpPost: HttpPost;
  /** Receives what the session code drops or refuses. */
  readonly logger: SessionLogger;
  /** Evaluates a media query. The browser uses `window.matchMedia`. */
  readonly matchMedia: (query: string) => MediaQuery;
  /** Writes text to the clipboard. The browser uses `navigator.clipboard`. */
  readonly writeClipboard: (text: string) => Promise<void>;
  /** Persistent key/value storage for this origin. The language choice lives here. */
  readonly localStore: KeyValueStore;
  /**
   * Key/value storage of this tab. The instructor token lives here and nowhere else (CP-01): a reload
   * keeps it, a closed tab does not. The landing page puts the token of a new training here, so it
   * never has to stand in an address (AN-07).
   */
  readonly sessionStore: KeyValueStore;
  /**
   * Where the app reports what its user did (AE-01). With analytics off it does nothing and
   * allocates nothing; the landing entry holds its events until the server has said whether analytics is
   * on. Tests that do not look at analytics provide `NO_ANALYTICS`.
   */
  readonly analytics: AnalyticsGate;
}

/**
 * Everything the pages of the routes need from the outside world: the services of the landing page
 * and the clocks, audio, sockets, tab storage and the device list. The routes get the browser's
 * after their code has loaded; tests provide fakes (TE-06).
 */
export interface AppServices extends LandingServices {
  /** The devices this app can run. */
  readonly devices: readonly AnyDeviceDefinition[];
  /** Creates the socket of a session client. */
  readonly createSocket: () => SessionSocket;
  /** The local clock; session time is derived from it. */
  readonly clock: Clock;
  /** Creates the audio service of a device, scheduled with the given clock. */
  readonly createAudioService: (clock: Clock) => AudioService;
  /** The client ID of this tab. */
  readonly loadClientId: () => ClientId;
}
