import { base } from "./base-setup.js";

import type { TimerName } from "./internal-events.js";

/** An action of the typed setup of the machine. */
export type MachineAction = ReturnType<typeof base.cancel>;

/**
 * Starts a timer on the injected clock, or restarts it when it runs: the previous schedule is
 * cancelled first, because a delayed event with the same id would otherwise fire twice
 * (`start:` and `restart:` of 13-statechart, "Timers").
 *
 * @param name - The timer.
 * @param delayMs - The delay in milliseconds.
 * @returns The action.
 */
export function startTimer(name: TimerName, delayMs: number): MachineAction {
  return base.enqueueActions(({ enqueue }) => {
    enqueue.cancel(name);
    enqueue.raise({ type: `timer.${name}` }, { id: name, delay: delayMs });
  });
}

/**
 * Stops a timer (`stop:`); nothing happens when it does not run.
 *
 * @param name - The timer.
 * @returns The action.
 */
export function stopTimer(name: TimerName): MachineAction {
  return base.cancel(name);
}
