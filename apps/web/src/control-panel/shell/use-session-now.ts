import { createSignal, onCleanup } from "solid-js";

import type { Clock } from "@openresus/kernel";

import type { Accessor } from "solid-js";

/** How often a shown clock moves, in milliseconds. */
const TICK_MS = 1000;

/**
 * Session time, read once a second from the injected clock. The first value is
 * the time at mount, so a paused clock still shows the join time.
 */
export function useSessionNow(clock: Clock): Accessor<number> {
  const [now, setNow] = createSignal(clock.now());
  const handle = clock.setInterval(() => {
    setNow(clock.now());
  }, TICK_MS);
  onCleanup(() => {
    clock.clearInterval(handle);
  });
  return now;
}
