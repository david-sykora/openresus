import type { ManualEnergyJ } from "./energy-list.js";

/** The charge time at 100 J in ms (07 "Charge time per energy", OQ-2290). */
const POINT_100_J_MS = 1240;

/** The charge time at 200 J in ms. */
const POINT_200_J_MS = 2900;

/** The charge time at 360 J in ms. */
const POINT_360_J_MS = 5200;

/** Below 100 J the charge time is proportional to the energy: 12.4 ms per J. */
const MS_PER_J_BELOW_100 = 12.4;

/** The floor of the charge time in ms (1 to 15 J). */
const FLOOR_MS = 200;

/** The table has the resolution of 10 ms. */
const RESOLUTION_MS = 10;

/** The line through two points at an energy. */
function lineMs(
  from: readonly [number, number],
  to: readonly [number, number],
  at: number,
): number {
  const [fromJ, fromMs] = from;
  const [toJ, toMs] = to;
  return fromMs + ((at - fromJ) / (toJ - fromJ)) * (toMs - fromMs);
}

/** The charge time in ms before rounding. */
function exactChargeTimeMs(energyJ: number): number {
  if (energyJ < 100) {
    return Math.max(FLOOR_MS, energyJ * MS_PER_J_BELOW_100);
  }
  return energyJ <= 200
    ? lineMs([100, POINT_100_J_MS], [200, POINT_200_J_MS], energyJ)
    : lineMs([200, POINT_200_J_MS], [360, POINT_360_J_MS], energyJ);
}

/**
 * The charging time of an energy in ms: piecewise linear through 100 J 1.24 s, 200 J 2.90 s and
 * 360 J 5.20 s, proportional below 100 J (12.4 ms per J) with a floor of 0.20 s, to 10 ms. It
 * depends only on the energy and is the same for the AED charge (D3-MAN-029, OQ-2290).
 *
 * @param energyJ - The energy to charge to.
 * @returns The time in ms.
 */
export function chargeTimeMs(energyJ: ManualEnergyJ): number {
  return Math.round(exactChargeTimeMs(energyJ) / RESOLUTION_MS) * RESOLUTION_MS;
}
