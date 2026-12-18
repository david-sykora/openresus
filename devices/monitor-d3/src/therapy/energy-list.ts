/** The selectable energies, lowest first; the same list for `Adu` and `Ped`, the top is `manual.maxEnergy` (D3-MAN-016, D3-SET-456). The protocol's status takes the same literals. */
const ENERGIES_J = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360,
] as const;

/** The energy of the Manual Defib list in joules: 1, 2, ... 10, 15, 20, 30, 50, 70, 100, 150, 170, 200, 300, 360 (D3-MAN-016). */
export type ManualEnergyJ = (typeof ENERGIES_J)[number];

/** The selectable energies, lowest first (D3-MAN-016). */
export const MANUAL_ENERGIES_J: readonly ManualEnergyJ[] = ENERGIES_J;

/**
 * The energy a step from `energyJ` selects: the next higher one for `1`, the next lower one for
 * `-1`. At the end of the list the energy stays: no wrap-around (D3-MAN-018).
 *
 * @param energyJ - The selected energy.
 * @param delta - `1` for `energyUp`, `-1` for `energyDown`.
 * @returns The new energy; `energyJ` itself at the end of the list.
 */
export function steppedEnergy(energyJ: ManualEnergyJ, delta: -1 | 1): ManualEnergyJ {
  const index = MANUAL_ENERGIES_J.indexOf(energyJ);
  return (
    MANUAL_ENERGIES_J.at(Math.max(0, Math.min(MANUAL_ENERGIES_J.length - 1, index + delta))) ??
    energyJ
  );
}

/**
 * Whether a step changes the energy: `false` at 360 J for `energyUp` and at 1 J for `energyDown`.
 *
 * @param energyJ - The selected energy.
 * @param delta - `1` for `energyUp`, `-1` for `energyDown`.
 * @returns `true` when the step selects another energy.
 */
export function canStepEnergy(energyJ: ManualEnergyJ, delta: -1 | 1): boolean {
  return steppedEnergy(energyJ, delta) !== energyJ;
}
