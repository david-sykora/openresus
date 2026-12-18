import { monitorD3FactoryProfile } from "@openresus/protocol";

import { enterManual } from "./manual-step.js";
import { FRESH_THERAPY } from "./therapy-model.js";

import type { ManualEnergyJ } from "./energy-list.js";
import type { TherapyInput, TherapyState, TherapyStep } from "./therapy-model.js";

/** The factory setup, an adult with the pads cable plugged in and the pads on at 80 ohm. */
export const INPUT: TherapyInput = {
  category: "adult",
  defaultEnergyAdu: 200,
  defaultEnergyPed: 50,
  autoDisarmS: 60,
  chargeToneVolume: "med",
  syncAfterShock: false,
  therapyCable: true,
  padsOn: true,
  impedanceOhm: 80,
  aed: monitorD3FactoryProfile.aed,
  patient: undefined,
};

/** The therapy of a device that has just entered Manual Defib mode. */
export function inManual(input: TherapyInput = INPUT): TherapyState {
  return enterManual(FRESH_THERAPY, input).state;
}

/** The effect kinds of a step, in order. */
export function kindsOf(step: TherapyStep): readonly string[] {
  return step.effects.map((effect) => effect.kind);
}

/** The state with another selected energy; the state must be in Manual Defib mode. */
export function withEnergy(state: TherapyState, energyJ: ManualEnergyJ): TherapyState {
  const { manual } = state;
  if (manual === undefined) {
    throw new Error("The state is not in Manual Defib mode");
  }
  return { ...state, manual: { ...manual, energyJ } };
}

/** The state with the notice `Energy Changed. Please Recharge.` on or off. */
export function withRecharge(state: TherapyState, recharge: boolean): TherapyState {
  const { manual } = state;
  if (manual === undefined) {
    throw new Error("The state is not in Manual Defib mode");
  }
  return { ...state, manual: { ...manual, recharge } };
}

/** A state in AED mode that holds a charge of the owner `aed`: no Manual Defib state. */
export function withAedCharge(state: TherapyState): TherapyState {
  const { charge } = state;
  if (charge === undefined) {
    throw new Error("The state holds no charge");
  }
  return { ...state, manual: undefined, charge: { ...charge, owner: "aed" } };
}
