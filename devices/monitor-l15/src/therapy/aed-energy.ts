/**
 * The energy protocol of the AED mode (06-aed, "Energy protocol", L15-AED-030 to L15-AED-032).
 * The device keeps a level index `L` and the flag `afterShock`.
 */

/**
 * The level after an analysis decision (L15-AED-031): a shock advised after a delivered shock
 * steps to the next level, never past the last one.
 *
 * @param level - The level index now.
 * @param afterShock - A shock was delivered since the last analysis.
 * @param shockAdvised - The decision was shockable.
 * @param levelCount - The number of levels of the protocol.
 * @returns The level index for this decision.
 */
export function levelAfterDecision(
  level: number,
  afterShock: boolean,
  shockAdvised: boolean,
  levelCount: number,
): number {
  const last = Math.max(0, levelCount - 1);
  return shockAdvised && afterShock ? Math.min(level + 1, last) : level;
}

/**
 * The charge energy of a level (L15-AED-031).
 *
 * @param protocol - The energies of the setup profile, ascending.
 * @param level - The level index.
 * @returns The energy in joules; the last entry when the level is past the end.
 */
export function levelEnergyJ(protocol: readonly number[], level: number): number {
  return protocol.at(Math.min(Math.max(level, 0), protocol.length - 1)) ?? 0;
}

/**
 * The energy of the next shock for the energy tile (L15-AED-003): the level the next shockable
 * decision would use.
 *
 * @param protocol - The energies of the setup profile, ascending.
 * @param level - The level index now.
 * @param afterShock - A shock was delivered since the last analysis.
 * @returns The energy in joules.
 */
export function nextShockEnergyJ(
  protocol: readonly number[],
  level: number,
  afterShock: boolean,
): number {
  return levelEnergyJ(protocol, levelAfterDecision(level, afterShock, true, protocol.length));
}
