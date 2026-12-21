import type { MachineContext } from "../machine/index.js";
import type { PacerPulse } from "../pacer/pacer-model.js";

/** What the signal history reads from the machine (C3-L12-018): the values the live samplers read from it. */
export interface MachineFacts {
  /** The pulses the pacer delivered lately with the capture each had, oldest first. */
  readonly pulses: readonly PacerPulse[];
  /** The refractory period of the pacing channel; `undefined` until the first pulse (C3-PAC-038). */
  readonly refractoryMs: number | undefined;
  /** The clock times of the shocks the device delivered, oldest first (C3-ECG-036). */
  readonly shockTimesMs: readonly number[];
}

/**
 * Reads the facts the history records from the machine context: the pulses and the refractory
 * period of the pacer and the shocks the device delivered (C3-L12-018, C3-ECG-036).
 *
 * @param context - The machine context.
 * @returns The facts.
 */
export function machineFactsOf(context: MachineContext): MachineFacts {
  return {
    pulses: context.pacer.pulses,
    refractoryMs: context.pacer.overlay?.refractoryMs,
    shockTimesMs: context.therapy.shockTimesMs,
  };
}
