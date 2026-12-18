import type { MachineContext } from "../machine/index.js";
import type { PacerPulse } from "../pacer/pacer-model.js";

/** What the signal history reads from the machine (C3-L12-018): the values the live samplers read from it. */
export interface MachineFacts {
  /** The pulses the pacer delivered lately with the capture each had, oldest first. */
  readonly pulses: readonly PacerPulse[];
  /** The refractory period of the pacing channel; `undefined` until the first pulse (C3-PAC-038). */
  readonly refractoryMs: number | undefined;
}

/**
 * Reads the facts the history records from the machine context. No shock is among them: the live
 * curves of MonitorC3 draw none (C3-L12-018).
 *
 * @param context - The machine context.
 * @returns The facts.
 */
export function machineFactsOf(context: MachineContext): MachineFacts {
  return {
    pulses: context.pacer.pulses,
    refractoryMs: context.pacer.overlay?.refractoryMs,
  };
}
