import rateLimit from "@fastify/rate-limit";

import type { Clock } from "@openresus/kernel";

import { RateLimitedError } from "./rate-limited-error.js";

import type { ServerInstance } from "./server-types.js";
import type { FastifyRateLimitStore, FastifyRateLimitStoreCtor } from "@fastify/rate-limit";
import type { FastifyReply, FastifyRequest } from "fastify";

/** Length of every rate limit window: one minute. */
export const RATE_LIMIT_WINDOW_MS = 60_000;

/** Length of the window of the cap on sessions created per client IP address: one hour. */
export const SESSION_CREATE_HOURLY_WINDOW_MS = 60 * 60 * 1000;

/** Requests per IP address and window for `POST /api/sessions`. */
export const SESSION_CREATE_LIMIT = 10;

/** Requests per IP address and window for `GET /api/sessions/:code/public`. */
export const SESSION_LOOKUP_LIMIT = 30;

/** Requests per IP address and window for `GET /api/sessions/:id/events`. */
export const EVENT_HISTORY_LIMIT = 120;

/** Requests per IP address and window for `GET /api/rhythms` and `GET /api/presets` (each counts on its own). */
export const CATALOGUE_LIMIT = 30;

/** Requests per IP address and window for the setup profile routes of a session (each route counts on its own). */
export const SETUP_PROFILES_LIMIT = 60;

/** Requests per minute and IP address for the scenario routes (SR-07). */
export const SCENARIOS_LIMIT = 60;

/**
 * Requests per minute and IP address for `POST /api/sessions/:id/scenario-import` (SI-01). The text
 * is read on the main thread, up to about 0.1 s for the worst one, so this limit is lower than that
 * of the routes that only read.
 */
export const SCENARIO_IMPORT_LIMIT = 10;

/** Most client keys one store remembers; the oldest are forgotten beyond it. */
export const MAX_TRACKED_CLIENTS = 10_000;

/** What the plugin reads after each counted request. */
export interface RateCount {
  /** Requests of the client in the current window, including this one. */
  readonly current: number;
  /** Milliseconds until the window ends. */
  readonly ttl: number;
}

/** Callback the plugin passes to {@link ClockRateLimitStore.incr}. */
export type RateCountCallback = (error: Error | null, result?: RateCount) => void;

interface RateWindow {
  count: number;
  readonly startedAtMs: number;
}

/**
 * Fixed-window request counter for `@fastify/rate-limit` that reads time from
 * the injected {@link Clock} instead of `Date.now`, so tests move time with a
 * fake clock (TE-03). It keeps counters in memory, which is enough for one
 * server process.
 */
export class ClockRateLimitStore implements FastifyRateLimitStore {
  private readonly clock: Clock;
  private readonly windows = new Map<string, RateWindow>();

  /**
   * @param clock - Time source of the windows.
   */
  constructor(clock: Clock) {
    this.clock = clock;
  }

  /**
   * Counts one request of a client.
   *
   * @param key - Client key (the IP address).
   * @param callback - Receives the number of requests in the current window and its remaining time in ms.
   * @param timeWindow - Window length in ms.
   */
  incr(key: string, callback: RateCountCallback, timeWindow: number): void {
    const nowMs = this.clock.now();
    const known = this.windows.get(key);
    const window =
      known !== undefined && nowMs - known.startedAtMs < timeWindow
        ? known
        : { count: 0, startedAtMs: nowMs };
    window.count += 1;
    this.remember(key, window, nowMs, timeWindow);
    callback(null, { current: window.count, ttl: timeWindow - (nowMs - window.startedAtMs) });
  }

  /**
   * Reads the count of a client without counting a request.
   *
   * @param key - Client key (the IP address).
   * @param timeWindow - Window length in ms.
   * @returns The requests of the client in the current window, 0 when its window is over.
   */
  current(key: string, timeWindow: number): number {
    const known = this.windows.get(key);
    if (known === undefined || this.clock.now() - known.startedAtMs >= timeWindow) {
      return 0;
    }
    return known.count;
  }

  /**
   * Creates a store for one route; every route counts on its own.
   *
   * @returns A new, empty store on the same clock.
   */
  child(): FastifyRateLimitStore {
    return new ClockRateLimitStore(this.clock);
  }

  private remember(key: string, window: RateWindow, nowMs: number, timeWindow: number): void {
    if (!this.windows.has(key) && this.windows.size >= MAX_TRACKED_CLIENTS) {
      for (const [other, otherWindow] of this.windows) {
        if (nowMs - otherWindow.startedAtMs >= timeWindow) {
          this.windows.delete(other);
        }
      }
      const oldest = this.windows.keys().next();
      if (this.windows.size >= MAX_TRACKED_CLIENTS && oldest.done !== true) {
        this.windows.delete(oldest.value);
      }
    }
    this.windows.set(key, window);
  }
}

/**
 * Builds the store constructor the plugin expects, bound to a clock.
 *
 * @param clock - Time source of the windows.
 * @returns A constructor that creates {@link ClockRateLimitStore} instances.
 */
export function createClockStoreConstructor(clock: Clock): FastifyRateLimitStoreCtor {
  return class extends ClockRateLimitStore {
    constructor() {
      super(clock);
    }
  };
}

/**
 * Adds the rate limit plugin to the application. It limits nothing by itself
 * (`global: false`); a route opts in with `config: { rateLimit: { max, timeWindow } }`.
 * Clients are told apart by IP address. A client over its limit gets
 * `rateLimited` (429).
 *
 * Register it before the routes that use it.
 *
 * @param app - Application to extend.
 * @param clock - Time source of the windows.
 */
export function registerRateLimit(app: ServerInstance, clock: Clock): void {
  void app.register(rateLimit, {
    global: false,
    store: createClockStoreConstructor(clock),
    errorResponseBuilder: (): RateLimitedError => new RateLimitedError(),
  });
}

/** A hook that rejects a request with {@link RateLimitedError} when its client is over a limit. */
export type RateLimitHook = (request: FastifyRequest, reply: FastifyReply) => Promise<void>;

/**
 * Creates the cap on sessions created per client IP address per hour (SE-11):
 * a second limit on `POST /api/sessions` next to the per-minute one, counted
 * separately and on the same injected clock. Use it as a `preHandler`, so only
 * requests that passed the per-minute limit and validation are counted. The
 * rejected answer has a `Retry-After` header.
 *
 * The rate limit plugin must be registered first (`registerRateLimit`).
 *
 * @param app - Application the plugin is registered on.
 * @param maxPerHour - Most sessions one client may create per hour.
 * @returns The hook to run before the handler.
 */
export function createHourlyLimitHook(app: ServerInstance, maxPerHour: number): RateLimitHook {
  const check = app.createRateLimit({
    max: maxPerHour,
    timeWindow: SESSION_CREATE_HOURLY_WINDOW_MS,
  });
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const result = await check(request);
    if (!result.isAllowed && result.isExceeded) {
      void reply.header("retry-after", result.ttlInSeconds);
      throw new RateLimitedError();
    }
  };
}
