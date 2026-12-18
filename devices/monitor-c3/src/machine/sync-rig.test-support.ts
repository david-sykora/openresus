import type { DeviceAction } from "@openresus/protocol";

import { send, snapshotOf } from "./harness.test-support.js";
import {
  PADS_ON,
  chargeToReady,
  idleRig,
  selectSync,
  therapyOf,
} from "./manual-rig.test-support.js";

import type { PatientOverrides } from "../monitoring/fixtures.test-support.js";
import type { SyncMode } from "../sync/sync-model.js";
import type { Harness, HarnessOptions } from "./harness.test-support.js";

export { therapyOf };

/** The `defibrillate` action of the protocol. */
export type DefibrillateAction = Extract<DeviceAction, Readonly<Record<"type", "defibrillate">>>;

/** The `syncChanged` action of the protocol. */
export type SyncChangedAction = Extract<DeviceAction, Readonly<Record<"type", "syncChanged">>>;

/**
 * A device in manual mode with the sync mode chosen and the charge ready: `Ready for shock`.
 *
 * @param mode - The sync mode to choose; the mission starts with Auto Sync.
 * @param patient - The patient snapshot given before the switch-on.
 * @param options - More options of the harness.
 * @returns The running machine in the ready stage.
 */
export function readyIn(
  mode: SyncMode,
  patient: PatientOverrides | null = PADS_ON,
  options: HarnessOptions = {},
): Harness {
  const harness = idleRig(patient, options);
  selectSync(harness, mode);
  chargeToReady(harness);
  return harness;
}

/** A QRS of the server rhythm at the clock time (`patient.qrs`). */
export function qrs(harness: Harness): void {
  send(harness, { type: "patient.qrs", at: harness.clock.now() });
}

/** The `defibrillate` actions that went to the server so far. */
export function defibrillations(harness: Harness): readonly DefibrillateAction[] {
  return harness.actions.flatMap((action) => (action.type === "defibrillate" ? [action] : []));
}

/** The `syncChanged` actions that went to the server so far, without their time. */
export function syncChanges(harness: Harness): readonly Omit<SyncChangedAction, "type" | "at">[] {
  return harness.actions.flatMap((action) =>
    action.type === "syncChanged"
      ? [{ on: action.on, ...(action.mode === undefined ? {} : { mode: action.mode }) }]
      : [],
  );
}

/** The id of the highlighted row of the open softkey menu, or `undefined` when none is open. */
export function highlightedId(harness: Harness): string | undefined {
  const menu = snapshotOf(harness).context.ui.softkeyMenu;
  return menu?.definition.entries.at(menu.index)?.id;
}

/** The stored sync mode. */
export function storedMode(harness: Harness): SyncMode {
  return snapshotOf(harness).context.sync.mode;
}
