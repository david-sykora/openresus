import { KernelError } from "./kernel-error.js";

/**
 * Checks the delay of a one-shot timer.
 *
 * @param delayMs - Delay in milliseconds.
 * @throws {KernelError} `INVALID_DELAY` when negative or not finite.
 */
export function assertValidDelay(delayMs: number): void {
  if (!Number.isFinite(delayMs) || delayMs < 0) {
    throw new KernelError("INVALID_DELAY", `Delay must be finite and >= 0, got ${String(delayMs)}`);
  }
}

/**
 * Checks the period of an interval timer. A period of 0 is rejected because it
 * would never let time advance.
 *
 * @param periodMs - Period in milliseconds.
 * @throws {KernelError} `INVALID_DELAY` when not finite or not greater than 0.
 */
export function assertValidPeriod(periodMs: number): void {
  if (!Number.isFinite(periodMs) || periodMs <= 0) {
    throw new KernelError(
      "INVALID_DELAY",
      `Interval period must be finite and > 0, got ${String(periodMs)}`,
    );
  }
}
