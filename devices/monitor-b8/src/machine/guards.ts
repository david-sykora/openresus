import { keepsSettings } from "../power/retention.js";

import type { MachineContext } from "./context.js";
import type { MonitorB8Event } from "./events.js";

/** What a guard of the machine reads: its context. */
interface ContextArgs {
  readonly context: MachineContext;
}

/** What a guard of the machine reads: the event. */
interface EventArgs {
  readonly event: MonitorB8Event;
}

/** Whether the event says that mains is present. */
function mainsComesBack(event: MonitorB8Event): boolean {
  return event.type === "server.setMains" && event.on;
}

/** Whether the event says that mains is lost. */
function mainsIsLost(event: MonitorB8Event): boolean {
  return event.type === "server.setMains" && !event.on;
}

/** The named guards of the machine. */
export const machineGuards = {
  /** B8-PWR-002: a new device starts in `standby` with mains. */
  hasMains: ({ context }: ContextArgs): boolean => context.mains,

  /** B8-PWR-016, B8-SET-021: `simulation.startMode` is `instant`. */
  instantStart: ({ context }: ContextArgs): boolean =>
    context.settings.simulation.startMode === "instant",

  /** PW15, PW13, PW14: mains came back. */
  mainsReturns: ({ event }: EventArgs): boolean => mainsComesBack(event),

  /** PW10, PW11: mains was lost. */
  mainsLost: ({ event }: EventArgs): boolean => mainsIsLost(event),

  /** PW13: the restart comes less than 15 min after the loss (B8-PWR-045). */
  withinRetention: ({ context }: ContextArgs): boolean =>
    context.lossAt !== undefined && keepsSettings(context.lossAt, context.clock.now()),
};
