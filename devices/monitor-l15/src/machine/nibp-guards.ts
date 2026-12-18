import { NIBP_READY_MS } from "./constants.js";
import { readingOf } from "./nibp-measure.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./events.js";

/** The arguments of a guard of the machine that reads the context. */
interface ContextArgs {
  readonly context: MachineContext;
}

/** The arguments of a guard of the machine that reads the event. */
interface EventArgs {
  readonly event: MachineEvent;
}

/** The named guards of the nibp region (13-statechart, NB01 to NB16). They only read the context or the event. */
export const nibpGuards = {
  /** NB03, NB04, NB05, NB06: the cuff is on the patient. */
  nibpCuffOn: ({ context }: ContextArgs): boolean => context.patient?.attachments.nibpCuff === true,
  /** NB08: an armed failure ends the measurement (checked at its end). */
  nibpFailureArmed: ({ context }: ContextArgs): boolean => context.nibp.nextFailure !== undefined,
  /** NB16: the systolic or diastolic pressure of the snapshot is `null` (OQ-332). */
  nibpReadingNull: ({ context }: ContextArgs): boolean =>
    readingOf(context.patient).kind === "none",
  /** NB10: the event sets an interval other than `Off`. */
  nibpIntervalSet: ({ event }: EventArgs): boolean =>
    event.type === "ui.nibpInterval" && event.minutes !== "off",
  /** NB01: the setup or the menu set an interval, so the countdown starts when the module is ready. */
  nibpIntervalConfigured: ({ context }: ContextArgs): boolean => context.nibp.interval !== "off",
};

/** The delays of the nibp region (13-statechart, "Timers"). */
export const nibpDelays = {
  /** NB01, L15-NBP-001: the module self-test. */
  nibpInit: NIBP_READY_MS,
  /** NB07, NB08, NB16: the seeded duration of the running measurement. */
  nibpMeasure: ({ context }: ContextArgs): number => context.nibp.measure?.durationMs ?? 0,
  /** NB05, NB06: the time to the next automatic measurement (the countdown of NB12). */
  nibpDue: ({ context }: ContextArgs): number =>
    Math.max(0, (context.nibp.dueAtMs ?? 0) - context.clock.now()),
};
