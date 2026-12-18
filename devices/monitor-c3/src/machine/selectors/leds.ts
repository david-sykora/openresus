import { powerLedOf } from "../../power/battery-model.js";

import type { PowerLedState } from "../../power/battery-model.js";
import type { MachineSnapshot } from "../snapshot.js";

/** The state of the operating status LED and the jog-dial light. */
export type LampState = "off" | "lit";

/** The three LEDs of the front panel (C3-CTL-042 to C3-CTL-045). */
export interface Leds {
  readonly operating: LampState;
  readonly power: PowerLedState;
  readonly jogdial: LampState;
}

/**
 * The LEDs as a function of the machine state, in the same frame as the state (C3-CTL-046): the
 * operating LED follows the pattern of the start-up and is lit while the device is on and during
 * the shutdown image; the power-supply LED follows mains and the batteries in every state; the
 * jog-dial light is lit for 0.6 s at the start-up and never otherwise (C3-PWR-060, C3-PWR-061,
 * C3-PWR-063, C3-CTL-056).
 *
 * @param snapshot - The state of the machine.
 * @returns The LEDs.
 */
export function ledsOf(snapshot: MachineSnapshot): Leds {
  const { context } = snapshot;
  const booting = snapshot.matches("booting");
  const operatingLit =
    snapshot.matches("on") ||
    snapshot.matches("shuttingDown") ||
    (booting && context.operatingLedLit);
  return {
    operating: operatingLit ? "lit" : "off",
    power: powerLedOf(context.slots, context.mains),
    jogdial: booting && context.jogLightLit ? "lit" : "off",
  };
}
