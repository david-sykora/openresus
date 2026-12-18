import type { MachineSnapshot } from "./selectors.js";

/** The Shock key flashes 0.25 s lit and 0.25 s dark, 2 Hz, from the start of its flashing (D3-MAN-035). */
export const SHOCK_LIGHT_HALF_PERIOD_MS = 250;

/** The state of the light of the Shock key (D3-CTL-073): whether it flashes and when the flashing began. */
export interface ShockLight {
  readonly flashing: boolean;
  /** The session time at which the flashing began; the first lit phase starts there. */
  readonly originMs: number;
}

/** The Shock key does not flash. */
export const SHOCK_LIGHT_OFF: ShockLight = { flashing: false, originMs: 0 };

/**
 * The light of the Shock key of the machine state (D3-MAN-035): it flashes from charge done while a
 * charge is stored, whatever its owner (Manual Defib mode and AED mode share the charge model), and
 * is dark otherwise.
 *
 * @param snapshot - The state of the machine.
 * @returns The state of the light.
 */
export function shockLightOf(snapshot: MachineSnapshot): ShockLight {
  const { charge } = snapshot.context.therapy;
  return charge?.phase === "charged"
    ? { flashing: true, originMs: charge.doneAtMs }
    : SHOCK_LIGHT_OFF;
}

/**
 * Whether the Shock key is in a lit phase of its flashing at a time (D3-CTL-073).
 *
 * @param light - The state of the light.
 * @param nowMs - The session time.
 * @returns `true` in a lit phase, `false` in a dark phase or when it does not flash.
 */
export function shockLitAt(light: ShockLight, nowMs: number): boolean {
  if (!light.flashing) {
    return false;
  }
  return Math.floor((nowMs - light.originMs) / SHOCK_LIGHT_HALF_PERIOD_MS) % 2 === 0;
}
