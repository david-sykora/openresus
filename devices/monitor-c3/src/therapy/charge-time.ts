/** A charge that runs: when it started and how long it takes, for the charge bar (C3-MAN-011, C3-AED-016). */
export interface ChargeRun {
  readonly startedAtMs: number;
  readonly durationMs: number;
}

/** The fixed part of the charge time: 0.5 s (C3-MAN-029, OQ-689). */
const BASE_MS = 500;

/** The part that grows with the energy: 4.8 s at 200 J (C3-MAN-029). */
const PER_200_J_MS = 4800;

/** The energy the growing part is related to. */
const REFERENCE_J = 200;

/** The factor of a therapy module battery at its low level with mains off (C3-MAN-036, OQ-692). */
const LOW_BATTERY_FACTOR = 1.3;

/**
 * The charge time t(E) = 0.5 s + 4.8 s x E / 200 J, 1.3 times that with the therapy module
 * battery at its low level and mains off (C3-MAN-029, C3-MAN-036, OQ-689, OQ-692): 2 J about
 * 0.55 s, 50 J 1.7 s, 100 J 2.9 s, 200 J 5.3 s.
 *
 * @param energyJ - The selected energy in joules.
 * @param batteryLow - Whether the therapy module battery is low and mains is off.
 * @returns The time from `Charging` to `Ready for shock` in whole milliseconds.
 */
export function chargeTimeMs(energyJ: number, batteryLow: boolean): number {
  const base = BASE_MS + (PER_200_J_MS * energyJ) / REFERENCE_J;
  return Math.round(batteryLow ? base * LOW_BATTERY_FACTOR : base);
}

/**
 * How far the charge bar has filled: linear from the start of the charge to its end
 * (C3-MAN-011, C3-AED-016).
 *
 * @param startedAtMs - The clock time at which the charge started.
 * @param durationMs - The charge time.
 * @param nowMs - The clock time now.
 * @returns A share from 0 to 1.
 */
export function chargeFraction(startedAtMs: number, durationMs: number, nowMs: number): number {
  if (durationMs <= 0) {
    return 1;
  }
  return Math.min(1, Math.max(0, (nowMs - startedAtMs) / durationMs));
}
