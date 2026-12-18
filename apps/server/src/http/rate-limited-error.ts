import { AppError } from "@openresus/kernel";

/** Machine-readable reason of a {@link RateLimitedError}. */
export type RateLimitedErrorCode = "RATE_LIMITED";

/**
 * A client sent more requests than its limit allows. The error handler
 * answers it with `rateLimited` (429).
 */
export class RateLimitedError extends AppError<RateLimitedErrorCode> {
  constructor() {
    super("RATE_LIMITED", "Too many requests");
  }
}
