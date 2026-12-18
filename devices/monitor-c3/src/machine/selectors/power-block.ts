import { batteryBars, mainsPercent, plugShowsCharging } from "../../power/battery-model.js";

import type { MachineSnapshot } from "../snapshot.js";

/** The battery symbol with the remaining running time, or the plug with the state of charge. */
export interface PowerBlock {
  readonly form: "battery" | "mains";
  /** The bars of the battery symbol, 0 to 4 (C3-PWR-042). */
  readonly bars: number;
  /** The remaining running time in minutes, shown in the battery form (C3-PWR-043). */
  readonly minutes: number;
  /** The state of charge in percent, shown in the mains form (C3-PWR-056). */
  readonly percent: number;
  /** The plug carries the lightning bolt while a present battery is below 100 % (C3-PWR-056). */
  readonly plugCharging: boolean;
}

/**
 * The power block of the status/alarm line. The form follows mains 4.5 s after it comes on and
 * 4.3 s after it goes off (C3-PWR-057); the minutes are recalculated at once on a change and every
 * 10 s (C3-PWR-043).
 *
 * @param snapshot - The state of the machine.
 * @returns The power block.
 */
export function powerBlockOf(snapshot: MachineSnapshot): PowerBlock {
  const { slots, powerBlockForm, remainingMinutes: minutes } = snapshot.context;
  return {
    form: powerBlockForm,
    bars: batteryBars(slots),
    minutes,
    percent: mainsPercent(slots),
    plugCharging: plugShowsCharging(slots),
  };
}
