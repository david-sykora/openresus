import type { Clock, TimerHandle } from "@openresus/kernel";

/** Delay before a coalesced vital press is sent. */
export const VITAL_COALESCE_MS = 300;

/** A coalescer that keeps the latest target and flushes after idle time. */
export interface Coalescer<TValue> {
  /** Shows `value` at once and schedules a flush of the last target. */
  readonly push: (value: TValue) => void;
  /** Cancels a pending flush without sending. */
  readonly cancel: () => void;
}

/**
 * Coalesces rapid presses: the last value is delivered after `delayMs` without a further press,
 * through the injected clock.
 *
 * @param clock - Session or fake clock.
 * @param delayMs - Idle delay before flush.
 * @param onFlush - Receives the last pushed value.
 */
export function createCoalescer<TValue>(
  clock: Clock,
  delayMs: number,
  onFlush: (value: TValue) => void,
): Coalescer<TValue> {
  let pending: TValue | undefined;
  let handle: TimerHandle | undefined;
  const clear = (): void => {
    if (handle !== undefined) {
      clock.clearTimeout(handle);
      handle = undefined;
    }
  };
  return {
    push: (value: TValue): void => {
      pending = value;
      clear();
      handle = clock.setTimeout(() => {
        handle = undefined;
        const target = pending;
        pending = undefined;
        if (target !== undefined) {
          onFlush(target);
        }
      }, delayMs);
    },
    cancel: (): void => {
      clear();
      pending = undefined;
    },
  };
}
