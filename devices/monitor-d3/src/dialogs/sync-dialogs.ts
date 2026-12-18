import type { TranslationKey } from "@openresus/i18n";

import type { MonitorD3Event } from "../machine/events.js";
import type { SyncSourceDialog, DialogState } from "./dialog-types.js";

/** A button of the sync source dialog (D3-SYN-021): its label and what it does. */
export interface SyncSourceButton {
  readonly labelKey: TranslationKey;
  readonly event: MonitorD3Event;
}

/**
 * The buttons of the sync source dialog in the order of the knob: `Local` and `Remote` side by side,
 * `Exit` below them (D3-SYN-021, D3-SYN-022). `Exit` closes the dialog as its `Cancel`.
 */
export const SYNC_SOURCE_BUTTONS: readonly SyncSourceButton[] = [
  { labelKey: "device.monitorD3.menu.syncSource.local", event: { type: "sync.local" } },
  { labelKey: "device.monitorD3.menu.syncSource.remote", event: { type: "sync.remote" } },
  { labelKey: "device.monitorD3.menu.syncSource.exit", event: { type: "dialog.close" } },
];

/**
 * The confirmation dialog of `Enter Sync` (D3-SYN-001): `Prompt` with `Are you sure to enter
 * [SYNC]?`, `Confirm` on `soft2` with the focus and `Cancel` on `soft3`.
 *
 * @returns The dialog.
 */
export function syncConfirmDialog(): DialogState {
  return {
    kind: "answers",
    titleKey: "device.monitorD3.screen.prompt",
    messageKey: "device.monitorD3.msg.areYouSureEnterSync",
    answers: [
      { slot: 1, labelKey: "device.monitorD3.softkey.confirm", event: { type: "sync.confirm" } },
      { slot: 2, labelKey: "device.monitorD3.softkey.cancel", event: { type: "dialog.close" } },
    ],
    focus: 0,
  };
}

/**
 * The sync source dialog of `Enter Sync` with `manual.remoteSync` on (D3-SYN-021): `Select Sync
 * Mode`, the focus on `Local`.
 *
 * @returns The dialog.
 */
export function syncSourceDialog(): SyncSourceDialog {
  return { kind: "syncSource", focus: 0 };
}
