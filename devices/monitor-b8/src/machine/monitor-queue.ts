import type { MachineContext } from "./context.js";
import type { MachineEffect } from "./effects.js";
import type { MonitorB8Event } from "./events.js";

/** The id and the delay of a delayed event. */
export interface DelayOptions {
  readonly id: string;
  readonly delay: number;
}

/** The part of the XState `enqueue` object that the monitoring actions need. */
export interface MonitorQueue {
  readonly assign: (changes: Partial<MachineContext>) => void;
  readonly cancel: (id: string) => void;
  readonly raise: (event: MonitorB8Event, options?: DelayOptions) => void;
  readonly emit: (effect: MachineEffect) => void;
}
