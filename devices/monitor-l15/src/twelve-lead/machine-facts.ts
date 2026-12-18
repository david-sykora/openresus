import type { MainsHz } from "@openresus/device-sdk/twelve-lead";

import { pacerRefractoryMs } from "../machine/index.js";

import type { MachineContext, PacerPulse } from "../machine/index.js";

/** What the signal history reads from the machine: the values the live samplers read from it. */
export interface MachineFacts {
  /** The mains frequency of the setup profile in force. */
  readonly mainsHz: MainsHz;
  /** The pulses the pacer delivered lately with the capture each had, oldest first. */
  readonly pulses: readonly PacerPulse[];
  /** The refractory period of the pacing channel now. */
  readonly refractoryMs: number;
  /** The session times of the shocks delivered, oldest first. */
  readonly shockTimesMs: readonly number[];
}

/**
 * Reads the facts the history records from the machine context.
 *
 * @param context - The machine context.
 * @returns The facts.
 */
export function machineFactsOf(context: MachineContext): MachineFacts {
  return {
    mainsHz: context.setup.general.lineFilterHz,
    pulses: context.pacer.pulses,
    refractoryMs: pacerRefractoryMs(context.pacer),
    shockTimesMs: context.therapy.shockTimesMs,
  };
}
