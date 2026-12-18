import { canStepEnergy } from "./energy-list.js";
import { canCharge } from "./manual-step.js";
import { canShock } from "./shock-step.js";

import type { AedPhase } from "../aed/aed-model.js";
import type { ManualEnergyJ } from "./energy-list.js";
import type { TherapyState } from "./therapy-model.js";

/**
 * What the input pipeline, the soft-key source and the menus read of the therapy (D3-CTL-040 to
 * D3-CTL-042, D3-MAN-056): a pure view of the machine state, so no part of them reads the state
 * itself.
 */
export interface TherapyFacts {
  /** The device is in Manual Defib mode. */
  readonly inManual: boolean;
  /** The selected energy; `undefined` outside Manual Defib mode. */
  readonly energyJ: ManualEnergyJ | undefined;
  /** `energyUp` would change the energy. */
  readonly canStepUp: boolean;
  /** `energyDown` would change the energy. */
  readonly canStepDown: boolean;
  /** `charge` would start charging. */
  readonly canCharge: boolean;
  /** `shock` acts: a stored charge. */
  readonly canShock: boolean;
  /** A charge is filling or stored: `Disarm` is offered (D3-MAN-031). */
  readonly chargeHeld: boolean;
  /** Sync is on: `soft2` reads `Exit Sync`. */
  readonly syncOn: boolean;
  /** `soft3` reads `Alarm Reset` (D3-MAN-056). */
  readonly alarmReset: boolean;
  /** The state of the AED mode; `undefined` outside AED mode (D3-AED-090). */
  readonly aedPhase: AedPhase | undefined;
}

/** No therapy: every other mode, and tests that build a view by hand. */
export const NO_THERAPY_FACTS: TherapyFacts = {
  inManual: false,
  energyJ: undefined,
  canStepUp: false,
  canStepDown: false,
  canCharge: false,
  canShock: false,
  chargeHeld: false,
  syncOn: false,
  alarmReset: false,
  aedPhase: undefined,
};

/**
 * The facts of the therapy.
 *
 * @param state - The therapy.
 * @param therapyCable - The pads cable is plugged in.
 * @param alarmReset - `soft3` is offered `Alarm Reset` (`alarmResetOfferedIn`).
 * @returns The facts.
 */
export function therapyFactsOf(
  state: TherapyState,
  therapyCable: boolean,
  alarmReset: boolean,
): TherapyFacts {
  const { manual } = state;
  return {
    inManual: manual !== undefined,
    energyJ: manual?.energyJ,
    canStepUp: manual !== undefined && canStepEnergy(manual.energyJ, 1),
    canStepDown: manual !== undefined && canStepEnergy(manual.energyJ, -1),
    canCharge: canCharge(state, { therapyCable }),
    canShock: canShock(state),
    chargeHeld: state.charge !== undefined,
    syncOn: manual?.sync.on === true,
    alarmReset,
    aedPhase: state.aed?.phase,
  };
}
