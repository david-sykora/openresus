import { z } from "zod";

import type { KeyValueStore } from "../../services/app-services.js";

/** Storage key of the mode of the mixing desk in this browser (MX-53). */
export const DESK_MODE_STORAGE_KEY = "openresus.controlPanel.deskMode.v1";

/** How a change of a numeric vital goes out: `now` at once ("Immediate"), `prepare` as a draft ("Prepare and send"). */
export const DeskModeSchema = z.enum(["now", "prepare"]);

/** The mode of the mixing desk. */
export type DeskMode = z.infer<typeof DeskModeSchema>;

/** The mode of a browser that chose none. */
export const DEFAULT_DESK_MODE: DeskMode = "now";

/**
 * Reads the mode of this browser (MX-53). A missing or invalid value is `now`.
 *
 * @param store - Browser local store.
 */
export function readDeskMode(store: KeyValueStore): DeskMode {
  const parsed = DeskModeSchema.safeParse(store.getItem(DESK_MODE_STORAGE_KEY));
  return parsed.success ? parsed.data : DEFAULT_DESK_MODE;
}

/**
 * Writes the mode for this browser.
 *
 * @param store - Browser local store.
 * @param mode - The mode to keep.
 */
export function writeDeskMode(store: KeyValueStore, mode: DeskMode): void {
  store.setItem(DESK_MODE_STORAGE_KEY, mode);
}
