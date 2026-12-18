import type { MonitorD3Mode } from "@openresus/protocol";

import type { DialogState } from "../dialogs/dialog-types.js";
import type { MonitorD3Event } from "../machine/events.js";
import type { MenuCatalogue, PanelState } from "../menus/menu-types.js";
import type { EditState } from "./edit.js";
import type { FocusTarget, FocusTargetId, TargetView } from "./focus-target.js";
import type { SoftKeySlots } from "./soft-keys.js";

/**
 * What the pipeline reads of the machine (D3-CTL-022, D3-CTL-053, D3-CTL-055): the mode, the cursor
 * and edit state, the targets of the main screen, the soft-key slots, and the panel or dialog that
 * is open with the menus and the password they read.
 */
export interface InputView {
  readonly mode: MonitorD3Mode;
  readonly focus: FocusTargetId | undefined;
  readonly edit: EditState | undefined;
  readonly targets: readonly FocusTarget[];
  readonly softKeys: SoftKeySlots;
  readonly panel: PanelState | undefined;
  readonly dialog: DialogState | undefined;
  readonly menus: MenuCatalogue;
  /** What the menus read of the device. */
  readonly view: TargetView;
  /** The cursor home of the mode, or `undefined` when no target has that id (D3-SCR-062). */
  readonly homeId: FocusTargetId | undefined;
  /** `manual.therapyPassword` of the profile in force (D3-SET-031). */
  readonly password: string;
}

/** The context fields an input changes; a field that is absent stays. */
export interface InputAssign {
  readonly focus?: FocusTargetId | undefined;
  readonly edit?: EditState | undefined;
  readonly panel?: PanelState | undefined;
  readonly dialog?: DialogState | undefined;
}

/**
 * What one input does (D3-CTL-023, D3-CTL-025): whether it had an effect, whether it plays
 * `tone-key`, the context fields it changes and the events it raises, in order.
 */
export interface InputOutcome {
  readonly effect: boolean;
  /** `tone-key` plays once: an effect, except for the Shock key (D3-CTL-025, D3-CTL-026). */
  readonly tone: boolean;
  readonly assign: InputAssign;
  readonly raise: readonly MonitorD3Event[];
}
