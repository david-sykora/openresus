import type { DeviceAction, SessionTimeMs } from "@openresus/protocol";

import { entryOf } from "../lookup.js";

import type { SyncMode } from "./sync-model.js";

/** The text of a mode in the entries of the event log: `Async`, `Auto` or `Sync` (C3-SYN-012, C3-SYN-017). */
const MODE_LOG_TEXTS: Readonly<Record<SyncMode, string>> = {
  async: "Async",
  sync: "Sync",
  autoSync: "Auto",
};

/**
 * The text of a mode as the shock entry names the selected mode (C3-SYN-012).
 *
 * @param mode - The stored mode.
 * @returns `Async`, `Sync` or `Auto`.
 */
export function selectedModeText(mode: SyncMode): string {
  return entryOf(MODE_LOG_TEXTS, mode);
}

/**
 * The text of a shock entry for the way the shock was released (C3-SYN-012).
 *
 * @param synchronized - The shock was released on a QRS.
 * @returns `Sync` or `Async`.
 */
export function appliedModeText(synchronized: boolean): string {
  return synchronized ? "Sync" : "Async";
}

/**
 * The entry of an applied mode change (SY20, C3-SYN-017): `Sync setting: <text>`.
 *
 * @param mode - The new mode.
 * @returns The text.
 */
export function syncSettingText(mode: SyncMode): string {
  return `Sync setting: ${selectedModeText(mode)}`;
}

/**
 * The `syncChanged` action of a mode (C3-SYN-017, OQ-713): `{ on: false }` for Async, `{ on: true,
 * mode: "sync" }` and `{ on: true, mode: "autoSync" }`.
 *
 * @param mode - The mode.
 * @param at - The session time.
 * @returns The action.
 */
export function syncChangedActionOf(mode: SyncMode, at: SessionTimeMs): DeviceAction {
  return mode === "async"
    ? { type: "syncChanged", on: false, at }
    : { type: "syncChanged", on: true, mode, at };
}
