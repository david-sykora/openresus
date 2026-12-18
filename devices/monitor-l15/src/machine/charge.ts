/**
 * The charge time of the defibrillator and the stored energy while it charges
 * (L15-MAN-012, L15-MAN-013). Pure functions: the machine keeps only the start
 * time and the duration.
 */

/** One anchor of the charge time table: the time to charge to an energy. */
interface ChargeAnchor {
  readonly energyJ: number;
  readonly timeMs: number;
}

/** The anchors of the charge time (L15-MAN-012); between them the time is linear in the energy. */
const CHARGE_ANCHORS: readonly ChargeAnchor[] = [
  { energyJ: 2, timeMs: 800 },
  { energyJ: 20, timeMs: 1100 },
  { energyJ: 100, timeMs: 2900 },
  { energyJ: 200, timeMs: 5700 },
  { energyJ: 300, timeMs: 8500 },
  { energyJ: 360, timeMs: 10_000 },
];

/** Factor of the charge time while both batteries are below the replace level (L15-MAN-013, OQ-063). */
export const LOW_BATTERY_CHARGE_FACTOR = 1.3;

function interpolate(lower: ChargeAnchor, upper: ChargeAnchor, energyJ: number): number {
  const share = (energyJ - lower.energyJ) / (upper.energyJ - lower.energyJ);
  return lower.timeMs + share * (upper.timeMs - lower.timeMs);
}

/**
 * The time to charge to an energy (L15-MAN-012, L15-MAN-013).
 *
 * @param energyJ - The energy to charge to, in joules.
 * @param lowBattery - Both batteries are below the replace level.
 * @returns The charge time in whole milliseconds. An energy outside the table range takes the
 * time of the nearest anchor.
 */
export function chargeTimeMs(energyJ: number, lowBattery: boolean): number {
  const first = CHARGE_ANCHORS.at(0);
  const last = CHARGE_ANCHORS.at(-1);
  if (first === undefined || last === undefined) {
    return 0;
  }
  const upperIndex = CHARGE_ANCHORS.findIndex((anchor) => anchor.energyJ >= energyJ);
  const upper = CHARGE_ANCHORS.at(upperIndex);
  const lower = CHARGE_ANCHORS.at(upperIndex - 1);
  let timeMs = last.timeMs;
  if (energyJ <= first.energyJ) {
    timeMs = first.timeMs;
  } else if (upperIndex > 0 && upper !== undefined && lower !== undefined) {
    timeMs = interpolate(lower, upper, energyJ);
  }
  return Math.round(lowBattery ? timeMs * LOW_BATTERY_CHARGE_FACTOR : timeMs);
}

/**
 * The energy stored while charging, as the running value shows it (L15-MAN-012):
 * it rises linearly in time from 0 to the target and is rounded down to whole
 * joules.
 *
 * @param targetJ - The energy charged to, in joules.
 * @param durationMs - The charge time in milliseconds.
 * @param elapsedMs - Time since the charge started, in milliseconds.
 * @returns The stored energy in whole joules; the target once the time is over.
 */
export function storedEnergyJ(targetJ: number, durationMs: number, elapsedMs: number): number {
  if (durationMs <= 0 || elapsedMs >= durationMs) {
    return targetJ;
  }
  return Math.floor((targetJ * Math.max(0, elapsedMs)) / durationMs);
}

/**
 * The share of the charge bar that is filled.
 *
 * @param durationMs - The charge time in milliseconds.
 * @param elapsedMs - Time since the charge started, in milliseconds.
 * @returns A number from 0 to 1.
 */
export function chargeFraction(durationMs: number, elapsedMs: number): number {
  if (durationMs <= 0) {
    return 1;
  }
  return Math.min(1, Math.max(0, elapsedMs / durationMs));
}
