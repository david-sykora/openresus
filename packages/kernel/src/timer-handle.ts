const TIMER_HANDLE_BRAND: unique symbol = Symbol("TimerHandle");

/**
 * Opaque identifier of a scheduled timer, returned by `Clock.setTimeout` and
 * `Clock.setInterval`.
 *
 * It is a branded type: a plain `number` (or a handle of the real
 * `setTimeout`) is not assignable to it, so handles of different clocks cannot
 * be mixed up by accident. Treat it as a token; do not inspect it.
 */
export interface TimerHandle {
  readonly [TIMER_HANDLE_BRAND]: true;
}

/**
 * Creates a fresh, unique timer handle.
 *
 * Each call returns a distinct object, so handles can be used as map keys.
 * For use by `Clock` implementations only.
 *
 * @returns A new opaque handle.
 */
export function createTimerHandle(): TimerHandle {
  const handle: TimerHandle = { [TIMER_HANDLE_BRAND]: true };
  return Object.freeze(handle);
}
