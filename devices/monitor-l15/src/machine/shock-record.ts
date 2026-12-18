import { MAX_SHOCK_NUMBER } from "@openresus/protocol";
import type { DeviceAction } from "@openresus/protocol";

import { sessionTimeOf } from "./session-time.js";

import type { MachineContext } from "./context.js";
import type { TherapyContext } from "./therapy-context.js";

/** Most shock times kept for the shock artefact; the waveform engine takes at most this many in one query. */
const MAX_SHOCK_TIMES = 1000;

/** What a delivered shock changes and reports; the Manual and the AED mode deliver it the same way (L15-MAN-021, L15-AED-018). */
export interface ShockRecord {
  /** The number of the shock, from 1. */
  readonly shockNumber: number;
  /** The therapy context after the shock: the time of the shock is noted and the charge is gone. */
  readonly therapy: TherapyContext;
  /** The `defibrillate` action for the server. */
  readonly action: DeviceAction;
  /** The line of the event log, `Shock X, NNNJ`. */
  readonly logText: string;
  /** Clock time in milliseconds of the shock. */
  readonly atMs: number;
}

/**
 * Records a shock delivered now (L15-MAN-021, L15-AED-018, L15-SYN-008).
 *
 * @param context - The context before the shock.
 * @param energyJ - The energy delivered, in joules.
 * @param synchronized - The shock was delivered at a sensed QRS in Sync mode.
 * @returns The new therapy context, the action and the log line.
 */
export function recordShock(
  context: MachineContext,
  energyJ: number,
  synchronized = false,
): ShockRecord {
  const atMs = context.clock.now();
  const shockNumber = Math.min(context.shockCount + 1, MAX_SHOCK_NUMBER);
  return {
    shockNumber,
    atMs,
    therapy: {
      ...context.therapy,
      shockAtMs: atMs,
      shockTimesMs: [...context.therapy.shockTimesMs, atMs].slice(-MAX_SHOCK_TIMES),
      chargedAtMs: undefined,
    },
    action: {
      type: "defibrillate",
      energyJ,
      synchronized,
      shockNumber,
      at: sessionTimeOf(context.clock),
    },
    logText: `Shock ${String(shockNumber)}, ${String(energyJ)}J`,
  };
}
