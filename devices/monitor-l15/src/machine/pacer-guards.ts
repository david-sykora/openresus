import { ecgLostNow } from "./pacer-state.js";

import type { MachineContext } from "./context.js";

/** The arguments of a guard of the machine that reads the context only. */
interface ContextArgs {
  readonly context: MachineContext;
}

/**
 * The named guards of the pacer (13-statechart, "Named guards": `pacerOn`,
 * `pacerCurrentAboveZero`). They only read the context.
 */
export const pacerGuards = {
  /** `pacerOn` (X01, TH102, ME14, EC03): the pacer is on. */
  pacerOn: ({ context }: ContextArgs): boolean => context.pacer.on,
  /** `pacerCurrentAboveZero` (PC29): the current is above 0. */
  pacerCurrentAboveZero: ({ context }: ContextArgs): boolean => context.pacer.currentMa > 0,
  /** PC28: the current is 0. */
  pacerCurrentZero: ({ context }: ContextArgs): boolean => context.pacer.currentMa === 0,
  /** PC22: the `noElectrodes` panel shows because the pads are off. */
  causeIsPads: ({ context }: ContextArgs): boolean => context.pacer.cause === "pads",
  /** PC27: the `noElectrodes` panel shows because the therapy cable is lost. */
  causeIsCable: ({ context }: ContextArgs): boolean => context.pacer.cause === "cable",
  /** PC14: the mode setting is `Demand` and the ECG source of channel 1 is lost. */
  fallsBackToNonDemand: ({ context }: ContextArgs): boolean =>
    context.pacer.modeSetting === "demand" && ecgLostNow(context),
  /** PC15: the ECG source is sensed again. */
  ecgSensedAgain: ({ context }: ContextArgs): boolean => !ecgLostNow(context),
};
