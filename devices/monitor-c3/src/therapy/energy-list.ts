import { MonitorC3SetupProfileSchema } from "@openresus/protocol";
import type { MonitorC3SetupProfile } from "@openresus/protocol";

/** A selectable shock energy in joules (C3-MAN-017, C3-SET-080). */
export type ManualEnergyJ = MonitorC3SetupProfile["defib"]["autoEnergyAedAdultJ"];

/**
 * The selectable energies in ascending order: 2, 3, 4, 5, 10, 15 to 200 in steps of 5, 43 levels
 * (C3-MAN-017). They are the allowed values of the setup field of the AED energy, which the
 * profile schema holds once for the protocol and the server.
 */
export const MANUAL_ENERGIES_J: readonly ManualEnergyJ[] =
  MonitorC3SetupProfileSchema.shape.defib.shape.autoEnergyAedAdultJ.def.values;

/** The lowest energy: the first energy when `Auto energy man.` is `Off` (C3-MAN-020, OQ-687). */
export const LOWEST_ENERGY_J: ManualEnergyJ = 2;

/** The softkeys `100` and `200` set these energies at once (C3-MAN-019). */
export const SOFTKEY_ENERGIES_J: readonly [ManualEnergyJ, ManualEnergyJ] = [100, 200];

/**
 * The energy of the first manual entry of a mission (C3-MAN-020, C3-SET-080): the setup value, or
 * the lowest level when the setup says `Off` (OQ-687).
 *
 * @param setup - The setup profile in force.
 * @returns The energy.
 */
export function firstEnergyOf(setup: MonitorC3SetupProfile): ManualEnergyJ {
  const { autoEnergyManualAdultJ } = setup.defib;
  return autoEnergyManualAdultJ === "off" ? LOWEST_ENERGY_J : autoEnergyManualAdultJ;
}

/**
 * The energy one level up or down (C3-MAN-021): clockwise is higher, the list ends at 2 J and
 * 200 J and does not wrap (OQ-684).
 *
 * @param energyJ - The energy now.
 * @param delta - One detent, `1` clockwise.
 * @returns The next energy, or `undefined` at the end of the list in that direction.
 */
export function stepEnergy(energyJ: ManualEnergyJ, delta: 1 | -1): ManualEnergyJ | undefined {
  const next = MANUAL_ENERGIES_J.indexOf(energyJ) + delta;
  return next < 0 ? undefined : MANUAL_ENERGIES_J.at(next);
}
