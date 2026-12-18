import type { MachineSnapshot } from "../snapshot.js";

/** The palette names are the setup values of `display.colours` (C3-SCR-080): `inverted` is dark. */
export type PaletteName = "inverted" | "default";

/**
 * The palette of the screen: the dark one is the default of every built-in profile; holding Monitor
 * for 3 s toggles it for the mission (UI33, C3-CTL-018).
 *
 * @param snapshot - The state of the machine.
 * @returns The palette in force.
 */
export function paletteOf(snapshot: MachineSnapshot): PaletteName {
  return snapshot.matches({ on: { display: "light" } }) ? "default" : "inverted";
}
