import type { MachineSnapshot } from "./snapshot.js";

/** The display mode of the screen (L15-SCR-006): the palette of L15-SCR-110 or of L15-SCR-111. */
export type DisplayMode = "fullColour" | "highContrast";

/**
 * Reads the display mode from the machine state (DS01, DS02).
 *
 * @param snapshot - The state of the machine.
 * @returns `highContrast` while the device is on in that mode; `fullColour` otherwise.
 */
export function selectDisplayMode(snapshot: MachineSnapshot): DisplayMode {
  return snapshot.matches({ on: { display: "highContrast" } }) ? "highContrast" : "fullColour";
}
