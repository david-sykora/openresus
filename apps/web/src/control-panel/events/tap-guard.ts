/** Taps on the same button closer together than this are one tap, in milliseconds. */
export const DOUBLE_TAP_MS = 500;

/** Lets only one of two quick taps on the same button through. */
export interface TapGuard {
  /**
   * Asks whether a tap on a button counts.
   *
   * @param key - Identifies the button (item and dose, criterion).
   * @returns `false` when the same button was accepted less than {@link DOUBLE_TAP_MS} ago.
   */
  readonly accept: (key: string) => boolean;
}

/**
 * Creates a guard against double taps.
 *
 * @param now - The local clock in milliseconds; injected so a test can move it.
 * @returns The guard; each button has its own window.
 */
export function createTapGuard(now: () => number): TapGuard {
  const accepted = new Map<string, number>();
  return {
    accept: (key): boolean => {
      const at = now();
      const previous = accepted.get(key);
      if (previous !== undefined && at - previous < DOUBLE_TAP_MS && at >= previous) {
        return false;
      }
      accepted.set(key, at);
      return true;
    },
  };
}
