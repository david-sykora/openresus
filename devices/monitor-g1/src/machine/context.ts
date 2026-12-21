import type { Clock } from "@openresus/device-sdk";
import { FACTORY_SETUP_PROFILE_ID } from "@openresus/protocol";
import type { DeviceAction, PatientSnapshot, SetupProfileId } from "@openresus/protocol";

import { IDLE_NIBP } from "./nibp-state.js";
import { initialPacing } from "./pacing-state.js";
import { START_STATE } from "./start-state.js";

import type { DefibrillationState } from "./defibrillation-state.js";
import type { EcgSource } from "./ecg-source.js";
import type { NibpState } from "./nibp-state.js";
import type { PacingState } from "./pacing-state.js";

/** What the host gives the machine when it is created. */
export interface MachineInput {
  /** The injected session clock: the time of every action the device reports. */
  readonly clock: Clock;
  /** Reports an action to the server. */
  readonly sendAction: (action: DeviceAction) => void;
}

/** The context of the MonitorG1 machine. */
export interface MachineContext extends MachineInput {
  /** The latest patient snapshot; `undefined` until the first one (G1-PLT-002). */
  readonly snapshot: PatientSnapshot | undefined;
  /** The profile id the status reports: `factory` until a command names another (G1-SET-004). */
  readonly setupProfileId: SetupProfileId;
  /** The ECG source in use. */
  readonly ecgSource: EcgSource;
  readonly defibrillation: DefibrillationState;
  readonly pacing: PacingState;
  readonly nibp: NibpState;
}

/**
 * The context of the device at its start (G1-PWR-004).
 *
 * @param input - What the host gives the machine.
 * @returns The start state.
 */
export function initialContext(input: MachineInput): MachineContext {
  return {
    ...input,
    snapshot: undefined,
    setupProfileId: FACTORY_SETUP_PROFILE_ID,
    ecgSource: START_STATE.ecgSource,
    defibrillation: {
      phase: "idle",
      chargePercent: 0,
      energyJ: START_STATE.energyJ,
      sync: START_STATE.sync,
      shockCount: START_STATE.shockCount,
      shockTimesMs: [],
      message: undefined,
      noQrs: false,
      wait: undefined,
      syncSinceMs: undefined,
    },
    pacing: initialPacing(),
    nibp: IDLE_NIBP,
  };
}
