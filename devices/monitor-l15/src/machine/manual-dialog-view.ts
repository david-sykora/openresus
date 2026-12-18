import type { MachineSnapshot } from "./snapshot.js";
import type { ManualDialog } from "./therapy-context.js";

/**
 * What the screen needs to know about the dialogs of the Manual access (06-aed, A30 to A35):
 * which screen shows and what it holds. Pure functions of the machine state.
 */

/** The ID of a dialog screen of the screen catalogue: the confirmation, the passcode, the passcode after a wrong code. */
export type ManualDialogScreenId = "SC-035" | "SC-036" | "SC-037";

/**
 * The screen of a dialog of the Manual access.
 *
 * @param dialog - The dialog that is open.
 * @returns `SC-035` for the confirmation, `SC-036` for the passcode entry and `SC-037` while the
 * wrong-code message shows.
 */
export function manualDialogScreenOf(dialog: ManualDialog): ManualDialogScreenId {
  if (dialog.kind === "confirm") {
    return "SC-035";
  }
  return dialog.incorrect ? "SC-037" : "SC-036";
}

/**
 * The screen of the dialog of the Manual access that shows (layer 3 of "Panel resolution", over
 * the AED panel).
 *
 * @param snapshot - The state of the machine.
 * @returns The screen; `undefined` when no dialog is open.
 */
export function selectManualDialog(snapshot: MachineSnapshot): ManualDialogScreenId | undefined {
  const { dialog } = snapshot.context.therapy;
  return dialog === undefined ? undefined : manualDialogScreenOf(dialog);
}
