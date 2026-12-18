import { menuSpec } from "../menus/index.js";
import { aedScreenOf, selectAedPanel } from "./aed-view.js";
import { selectManualDialog } from "./manual-dialog-view.js";
import { pacingScreenOf } from "./pacer-view.js";
import { selectTherapyPanel, therapyScreenOf } from "./therapy-view.js";

import type { MenuScreenId } from "../menus/index.js";
import type { AedScreenId } from "./aed-view.js";
import type { ManualDialogScreenId } from "./manual-dialog-view.js";
import type { PacerLineScreenId, PacingDialogScreenId } from "./pacer-view.js";
import type { MachineSnapshot } from "./snapshot.js";
import type { TherapyScreenId } from "./therapy-view.js";

/** The ID of a screen of the screen catalogue that the machine selects (15-screen-catalogue). */
export type ScreenId =
  | "SC-001"
  | "SC-002"
  | "SC-003"
  | "SC-004"
  | "SC-005"
  | AedScreenId
  | ManualDialogScreenId
  | PacingDialogScreenId
  | PacerLineScreenId
  | TherapyScreenId
  | MenuScreenId;

/**
 * Whether a screen is the home screen or a screen of a menu on top of it: the
 * screens that have the waveform channels (L15-SCR-003).
 *
 * @param id - The screen, `undefined` while the device is off.
 * @returns True when the channels are drawn.
 */
export function showsChannels(id: ScreenId | undefined): boolean {
  return id !== undefined && id !== "SC-001" && id !== "SC-002" && id !== "SC-003";
}

/** The boot frame that shows (SC-001 to SC-003), or the blank screen of a synchronised discharge (SC-047), which covers an open menu too. */
function frameScreenOf(snapshot: MachineSnapshot): ScreenId | undefined {
  if (snapshot.matches({ booting: "whiteFrame" })) {
    return "SC-001";
  }
  if (snapshot.matches({ booting: "splash" })) {
    return "SC-002";
  }
  if (snapshot.matches({ booting: "headers" })) {
    return "SC-003";
  }
  return snapshot.matches({ on: { therapy: { manual: "syncDischarge" } } }) ? "SC-047" : undefined;
}

/**
 * The home screen when no panel shows: the pacing dialog (SC-050 to SC-052), the pacer line (SC-053)
 * unless the speed dial outlines an area, or the plain home screen (SC-004, SC-005).
 */
function homeScreenOf(snapshot: MachineSnapshot): ScreenId {
  const pacing = pacingScreenOf(snapshot);
  const outlined = snapshot.context.outline !== undefined;
  if (pacing !== undefined && (pacing !== "SC-053" || !outlined)) {
    return pacing;
  }
  return outlined ? "SC-005" : "SC-004";
}

/**
 * Chooses the screen from the machine state: the boot frames (SC-001 to
 * SC-003), the blank screen of a synchronised discharge (SC-047), the screen of the open menu, the
 * Manual panel of the therapy region (SC-040 to SC-046), the dialog of the Manual access (SC-035 to
 * SC-037), the AED panel (SC-020 to SC-034), the pacing dialog (SC-050 to SC-052) or the home screen
 * with the pacer line (SC-053) or without it (SC-004), with an outline (SC-005, L15-SCR-054). A
 * menu is opened over a therapy panel without changing it (OQ-138).
 *
 * @param snapshot - The state of the machine.
 * @returns The screen; `undefined` while the device is off.
 */
export function selectScreen(snapshot: MachineSnapshot): ScreenId | undefined {
  if (snapshot.matches("off")) {
    return undefined;
  }
  const frame = frameScreenOf(snapshot);
  if (frame !== undefined) {
    return frame;
  }
  const { menu } = snapshot.context;
  if (menu !== undefined) {
    return menuSpec(menu.id).screen;
  }
  const dialog = selectManualDialog(snapshot);
  if (dialog !== undefined) {
    return dialog;
  }
  const panel = selectTherapyPanel(snapshot);
  if (panel !== undefined) {
    return therapyScreenOf(panel);
  }
  const aedPanel = selectAedPanel(snapshot);
  if (aedPanel !== undefined) {
    return aedScreenOf(aedPanel, snapshot.context);
  }
  return homeScreenOf(snapshot);
}
