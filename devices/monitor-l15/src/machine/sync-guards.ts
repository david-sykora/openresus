import { ecgSourceOnChannel1, qrsTimesDelivery } from "./sync-sensing.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./events.js";

/** The arguments of a guard of the machine that reads the context and the event. */
interface EventArgs {
  readonly context: MachineContext;
  readonly event: MachineEvent;
}

/** The arguments of a guard of the machine that reads the context only. */
interface ContextArgs {
  readonly context: MachineContext;
}

/**
 * The named guards of the Sync mode (13-statechart, "Named guards": `syncOn`,
 * `ecgSourceOnChannel1`). They only read the context and the event.
 */
export const syncGuards = {
  /** `syncOn` (TH101, TH107, TH112, TH113): Sync mode is on. */
  syncOn: ({ context }: ContextArgs): boolean => context.therapy.syncOn,
  /** TH103: Sync is on and channel 1 has an ECG source, so a QRS is sensed (OQ-330). */
  syncSenses: ({ context }: ContextArgs): boolean =>
    context.therapy.syncOn && ecgSourceOnChannel1(context),
  /** TH105: Sync is on and channel 1 has no ECG source, so CHARGE shows `Cannot Charge`. */
  syncWithoutSource: ({ context }: ContextArgs): boolean =>
    context.therapy.syncOn && !ecgSourceOnChannel1(context),
  /** TH108: the QRS times the delivery of the held SHOCK (L15-SYN-006). */
  syncDelivers: ({ context, event }: EventArgs): boolean =>
    event.type === "qrs.detected" &&
    context.therapy.syncOn &&
    ecgSourceOnChannel1(context) &&
    qrsTimesDelivery(event, context.therapy.syncShockPressedAtMs, context.clock.now()),
};
