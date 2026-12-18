import type { KeyValueStore } from "../../services/app-services.js";

/** Storage key of "Close after recording". */
export const CLOSE_AFTER_ENTRY_STORAGE_KEY = "openresus.controlPanel.closeAfterEntry.v1";

/** Reads "Close after recording". It is on unless this browser stored `false`. */
export function readCloseAfterEntry(store: KeyValueStore): boolean {
  return store.getItem(CLOSE_AFTER_ENTRY_STORAGE_KEY) !== "false";
}

/** Writes "Close after recording" for this browser. */
export function writeCloseAfterEntry(store: KeyValueStore, value: boolean): void {
  store.setItem(CLOSE_AFTER_ENTRY_STORAGE_KEY, value ? "true" : "false");
}
