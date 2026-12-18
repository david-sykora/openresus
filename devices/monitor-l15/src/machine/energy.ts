/**
 * The selectable Manual energies and the manual energy protocol (L15-MAN-001,
 * L15-MAN-002, L15-MAN-003).
 */

/** The selectable energies in joules, lowest first (L15-MAN-001). */
export const ENERGY_LEVELS: readonly number[] = [
  2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 125, 150, 175, 200, 225, 250, 275, 300, 325,
  360,
];

/**
 * Steps the energy one level (L15-MAN-003): up for `1`, down for `-1`. The list
 * has no wrap, so the energy stays at either end. An energy that is not a level
 * of the list steps to the next level in that direction.
 *
 * @param energyJ - The energy now, in joules.
 * @param delta - `1` for the next higher level, `-1` for the next lower one.
 * @returns The energy after the step, in joules.
 */
export function stepEnergy(energyJ: number, delta: -1 | 1): number {
  const higher = ENERGY_LEVELS.find((level) => level > energyJ);
  const lower = ENERGY_LEVELS.findLast((level) => level < energyJ);
  const next = delta === 1 ? higher : lower;
  return next ?? energyJ;
}

/**
 * The energy a manual energy protocol gives for the next shock (L15-MAN-002,
 * L15-MAN-024): the entry for the number of shocks delivered so far, the last
 * entry once the list is used up.
 *
 * @param protocol - The protocol of the setup profile, or `null` when it is inactive.
 * @param shockCount - The number of shocks delivered.
 * @returns The energy in joules, or `undefined` when no protocol is active.
 */
export function protocolEnergy(
  protocol: readonly number[] | null,
  shockCount: number,
): number | undefined {
  if (protocol === null) {
    return undefined;
  }
  return protocol.at(Math.min(shockCount, protocol.length - 1));
}
