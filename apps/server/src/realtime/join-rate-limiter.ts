import type { Clock } from "@openresus/kernel";

import { ClockRateLimitStore, RATE_LIMIT_WINDOW_MS } from "../http/rate-limit.js";

/** Refused join attempts per client IP address and minute before every further join is refused. */
export const JOIN_ATTEMPT_LIMIT = 10;

/**
 * Counts the refused join attempts per client address to stop session code guessing. A successful
 * join does not count, so a room whose devices all join again from one address (one NAT or proxy)
 * after a network outage is not locked out.
 */
export interface JoinRateLimiter {
  /**
   * Tells whether a client has used up its refused attempts of the current window.
   *
   * @param address - The client address (see `resolveClientAddress`).
   * @returns `true` once the client had {@link JOIN_ATTEMPT_LIMIT} refused attempts in the window.
   */
  isBlocked(address: string): boolean;

  /**
   * Counts one refused join attempt of a client.
   *
   * @param address - The client address.
   */
  countRefusal(address: string): void;
}

/**
 * Creates the join rate limiter: fixed one-minute windows per client address,
 * time from the injected clock, in memory (one server process).
 *
 * @param clock - Time source of the windows.
 * @returns A limiter with no history.
 */
export function createJoinRateLimiter(clock: Clock): JoinRateLimiter {
  const store = new ClockRateLimitStore(clock);
  return {
    isBlocked: (address: string): boolean =>
      store.current(address, RATE_LIMIT_WINDOW_MS) >= JOIN_ATTEMPT_LIMIT,
    countRefusal: (address: string): void => {
      store.incr(
        address,
        () => {
          // Only the count matters here; it is read back with `current`.
        },
        RATE_LIMIT_WINDOW_MS,
      );
    },
  };
}
