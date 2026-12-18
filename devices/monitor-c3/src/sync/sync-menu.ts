import type { TranslationKey } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { SYNC_MODES } from "./sync-model.js";

import type { SoftkeyMenuDefinition, SoftkeySlot } from "../menus/softkey-menu.js";
import type { SyncMode } from "./sync-model.js";

/** The id of the sync softkey context menu (C3-SYN-001). */
export const SYNC_MENU_ID = "sync";

/** The softkey `Sync` of the manual line (C3-MAN-015). */
export const SYNC_SLOT: SoftkeySlot = 2;

/** What the sync menu looks at: the stored mode, which it highlights when it opens. */
export interface SyncMenuView {
  readonly mode: SyncMode;
}

/** The menu text of each mode (C3-SYN-001). */
const MODE_TEXT_KEYS: Readonly<Record<SyncMode, TranslationKey>> = {
  async: "device.monitorC3.msg.syncAsync",
  sync: "device.monitorC3.msg.syncSync",
  autoSync: "device.monitorC3.msg.syncAuto",
};

/**
 * The sync softkey context menu on softkey 2 of manual mode (C3-SYN-001): three rows from the top
 * `Async.`, `Sync.`, `Auto Sync.`, the stored mode highlighted when it opens. A further press of the
 * softkey moves up and wraps (SY03), the jog dial moves one row per detent, clockwise down, and
 * wraps (SY04); the highlighted mode applies when the menu closes (SY05).
 *
 * @param view - The stored mode.
 * @returns The definition.
 */
export function syncMenuOf(view: SyncMenuView): SoftkeyMenuDefinition {
  return {
    id: SYNC_MENU_ID,
    slot: SYNC_SLOT,
    modes: ["manual"],
    entries: SYNC_MODES.map((mode) => ({ id: mode, textKey: entryOf(MODE_TEXT_KEYS, mode) })),
    initialIndex: SYNC_MODES.indexOf(view.mode),
    appliesAtOnce: false,
    clockwiseMoves: "down",
    wraps: true,
  };
}

/**
 * The mode that a menu entry stands for.
 *
 * @param entryId - The id of an entry of the sync menu.
 * @returns The mode, or `undefined` for an unknown entry.
 */
export function modeOfEntry(entryId: string): SyncMode | undefined {
  return SYNC_MODES.find((mode) => mode === entryId);
}
