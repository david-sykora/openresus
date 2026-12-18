import { sessionTimeOf } from "./session-time.js";

import type { MachineContext } from "./context.js";
import type { LogEventEffect, SendActionEffect } from "./effects.js";

/**
 * The effects of a change of the Sync mode (L15-SYN-011): the action `syncChanged { on, at }` for
 * the server and the line of the event log.
 */

/**
 * The action that reports a change of the Sync mode.
 *
 * @param context - The machine context, for the clock.
 * @param on - Sync is on after the change.
 * @returns The effect that sends `syncChanged`.
 */
export function syncChangedEffect(context: MachineContext, on: boolean): SendActionEffect {
  return {
    type: "sendAction",
    action: { type: "syncChanged", on, at: sessionTimeOf(context.clock) },
  };
}

/**
 * The line of the event log for a change of the Sync mode (`Sync on`, `Sync off`).
 *
 * @param context - The machine context, for the clock.
 * @param on - Sync is on after the change.
 * @returns The effect that logs the change.
 */
export function syncLogEffect(context: MachineContext, on: boolean): LogEventEffect {
  return { type: "logEvent", text: on ? "Sync on" : "Sync off", atMs: context.clock.now() };
}
