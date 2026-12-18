import type { TherapyInput } from "./therapy-effects.js";

/**
 * The electrodes are usable: the pads are plugged into the device and on the patient (06-aed
 * "Therapy electrodes and impedance", guard `electrodesOk`). The impedance class is `OK` then
 * (MD-11).
 *
 * @param input - What the step looks at.
 * @returns `true` when an analysis and a shock are possible.
 */
export function electrodesOk(input: TherapyInput): boolean {
  return input.cableConnected && input.padsOn;
}

/**
 * The AED energy can be changed (C3-AED-065, `energyUnlocked`): `Auto energy AED` ► `Locked` is
 * off in the setup.
 *
 * @param input - What the step looks at.
 * @returns `true` when the energy softkeys and the selection exist.
 */
export function energyUnlocked(input: TherapyInput): boolean {
  return !input.setup.defib.aedEnergyLocked;
}
