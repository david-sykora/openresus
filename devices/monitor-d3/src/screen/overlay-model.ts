import type { Translator } from "@openresus/i18n";

import { focusBoxOf, isCursorId } from "../cursor/cursor-boxes.js";
import { ecg2RowOf, mainLayoutOf } from "../cursor/cursor-targets.js";
import { focusTargetsOf } from "../machine/input-selectors.js";
import { targetViewOf } from "../machine/input-view.js";
import { batteryDepletedDialog, modeOf } from "../machine/selectors.js";
import { messageText } from "../messages/message-text.js";
import { PACER_MODES } from "../pacer/pacer-model.js";
import { plainText } from "../plain-text.js";
import { passwordViewOf, syncSourceViewOf } from "./dialog-view.js";
import { CATEGORY_CENTRE_X } from "./layout.js";
import { pacerModeText } from "./pacer-window-model.js";
import { panelViewOf } from "./panel-view.js";
import {
  PACER_MODE_CAP_TOP,
  PACER_MODE_FIT_PX,
  PACER_MODE_TEXT_X,
  PACER_OUTPUT_VALUE_FIT_PX,
  PACER_OUTPUT_VALUE_RIGHT,
  PACER_RATE_VALUE_RIGHT,
  PACER_VALUE_CAP_TOP,
  PACER_RATE_VALUE_FIT_PX,
} from "./window-layout.js";

import type { CursorId } from "../cursor/cursor-boxes.js";
import type { DialogState } from "../dialogs/dialog-types.js";
import type { MachineSnapshot } from "../machine/selectors.js";
import type { DialogViewProps } from "./DialogFrame.js";
import type { Box } from "./layout.js";
import type { PanelView } from "./panel-view.js";
import type { TypeClass } from "./typography.js";

/**
 * The views of the cursor, the panel and the dialogs as pure functions of the machine state (UI-41):
 * the main screen draws what they return.
 */

/** Whether a menu panel, a dialog or the depleted dialog covers the lower screen (D3-SCR-019, D3-SCR-083). */
export function overlayOpenOf(snapshot: MachineSnapshot): boolean {
  const { panel, dialog } = snapshot.context;
  return panel !== undefined || dialog !== undefined || batteryDepletedDialog(snapshot);
}

/** The text shown in a field in edit and its type class (D3-SCR-063). */
export interface EditLook {
  readonly text: string;
  readonly typeClass: TypeClass;
  /** The `x` the text is centred on. */
  readonly centreX: number;
}

/** The text of a focused pacer field, drawn over its filled box in `pacerFocusText` (D3-PAC-019, D3-SCR-050). */
export interface PacerFocusText {
  readonly text: string;
  readonly typeClass: TypeClass;
  /** The `x` of the left edge of the text, or of its right edge for the digits. */
  readonly x: number;
  readonly anchor: "start" | "end";
  /** The first row of the capitals or digits. */
  readonly capTop: number;
  readonly fitWidth: number;
}

/** The cursor as drawn (D3-SCR-059, D3-SCR-063, D3-SCR-050). */
export interface CursorView {
  readonly id: CursorId;
  readonly box: Box;
  /** A pacer field is a filled box instead of the outline (D3-SCR-050). */
  readonly pacerField: boolean;
  /** The text of the pacer field in `pacerFocusText`; the shown mode while the mode is in edit (D3-PAC-019, D3-PAC-023); `undefined` for every other element. */
  readonly pacerText: PacerFocusText | undefined;
  /** The field is in edit (D3-CTL-054); a pacer field in edit looks the same as in focus (D3-PAC-019). */
  readonly editing: boolean;
  /** The value shown in place while the field is in edit. */
  readonly edit: EditLook | undefined;
}

const PACER_FIELDS: readonly string[] = ["pacerMode", "pacerRate", "pacerOutput"];

/**
 * The text a focused pacer field shows (D3-PAC-019): the mode as text, with the choice not yet
 * confirmed while it is in edit (D3-PAC-023), the rate and output as digits.
 */
function pacerFocusTextOf(
  snapshot: MachineSnapshot,
  focus: string,
  i18n: Translator,
): PacerFocusText | undefined {
  const { pacer, edit } = snapshot.context;
  if (pacer === undefined) {
    return undefined;
  }
  switch (focus) {
    case "pacerMode": {
      const shown =
        (edit?.targetId === focus ? PACER_MODES.at(edit.index) : undefined) ?? pacer.mode;
      return {
        text: pacerModeText(shown, i18n),
        typeClass: "windowLabel",
        x: PACER_MODE_TEXT_X,
        anchor: "start",
        capTop: PACER_MODE_CAP_TOP,
        fitWidth: PACER_MODE_FIT_PX,
      };
    }
    case "pacerRate":
      return {
        text: String(pacer.rate),
        typeClass: "pacerValue",
        x: PACER_RATE_VALUE_RIGHT,
        anchor: "end",
        capTop: PACER_VALUE_CAP_TOP,
        fitWidth: PACER_RATE_VALUE_FIT_PX,
      };
    case "pacerOutput":
      return {
        text: String(pacer.output),
        typeClass: "pacerValue",
        x: PACER_OUTPUT_VALUE_RIGHT,
        anchor: "end",
        capTop: PACER_VALUE_CAP_TOP,
        fitWidth: PACER_OUTPUT_VALUE_FIT_PX,
      };
    default:
      return undefined;
  }
}

/** The text of the value in edit: the category shows `Adu` or `Ped`. */
function editLookOf(snapshot: MachineSnapshot, box: Box, i18n: Translator): EditLook | undefined {
  const { edit } = snapshot.context;
  if (edit === undefined) {
    return undefined;
  }
  const mode = modeOf(snapshot);
  const target =
    mode === undefined
      ? undefined
      : focusTargetsOf(snapshot).find((candidate) => candidate.id === edit.targetId);
  const value = target?.field?.values.at(edit.index);
  if (value === undefined) {
    return undefined;
  }
  const centreX = Math.floor((box.left + box.right + 1) / 2);
  return edit.targetId === "category"
    ? {
        text: plainText(
          i18n,
          value === "pediatric"
            ? "device.monitorD3.screen.category.pediatric"
            : "device.monitorD3.screen.category.adult",
        ),
        typeClass: "topLabel",
        centreX: CATEGORY_CENTRE_X,
      }
    : { text: String(value), typeClass: "waveLabel", centreX };
}

/**
 * The cursor (D3-SCR-059 to D3-SCR-066): the focus box of the element that has it, hidden while a
 * panel or dialog is open or while the device has none.
 *
 * @param snapshot - The state of the machine.
 * @param i18n - The translator of the screen language.
 * @returns The cursor, or `undefined` when none is drawn.
 */
export function cursorViewOf(snapshot: MachineSnapshot, i18n: Translator): CursorView | undefined {
  const mode = modeOf(snapshot);
  const { focus } = snapshot.context;
  if (mode === undefined || focus === undefined || overlayOpenOf(snapshot)) {
    return undefined;
  }
  const view = targetViewOf(snapshot.context, mode);
  const layout = mainLayoutOf(view);
  const known = focusTargetsOf(snapshot).some((target) => target.enabled && target.id === focus);
  if (!known || !isCursorId(focus)) {
    return undefined;
  }
  const box = focusBoxOf(focus, layout, ecg2RowOf(view, layout));
  return box === undefined
    ? undefined
    : {
        id: focus,
        box,
        pacerField: PACER_FIELDS.includes(focus),
        pacerText: pacerFocusTextOf(snapshot, focus, i18n),
        editing: snapshot.context.edit?.targetId === focus,
        edit: editLookOf(snapshot, box, i18n),
      };
}

/**
 * The panel that is open (D3-SCR-067 to D3-SCR-076).
 *
 * @param snapshot - The state of the machine.
 * @param i18n - The translator of the screen language.
 * @returns The view, or `undefined` for no panel.
 */
export function panelViewFor(snapshot: MachineSnapshot, i18n: Translator): PanelView | undefined {
  const { panel, menus } = snapshot.context;
  const mode = modeOf(snapshot);
  return panel === undefined || mode === undefined
    ? undefined
    : panelViewOf(menus, panel, targetViewOf(snapshot.context, mode), i18n);
}

/** The view of an open dialog: the password dialog, the sync source dialog or a message with answers on the soft keys. */
function dialogViewOf(dialog: DialogState, i18n: Translator): Omit<DialogViewProps, "colours"> {
  switch (dialog.kind) {
    case "password":
      return {
        title: plainText(i18n, "device.monitorD3.screen.enterPassword"),
        message: "",
        password: passwordViewOf(dialog, i18n),
      };
    case "syncSource":
      return {
        title: plainText(i18n, "device.monitorD3.msg.selectSyncMode"),
        message: "",
        password: undefined,
        sync: syncSourceViewOf(dialog, i18n),
      };
    case "answers":
      return {
        title: plainText(i18n, dialog.titleKey),
        message: plainText(i18n, dialog.messageKey),
        password: undefined,
      };
  }
}

/**
 * The dialog that is open (D3-SCR-080): the dialog of the manual therapy access, and over it the
 * depleted battery dialog, which has no title, no buttons and no focus (D3-SCR-082, OQ-2420).
 *
 * @param snapshot - The state of the machine.
 * @param i18n - The translator of the screen language.
 * @returns The views of the dialogs in drawing order, the one on top last.
 */
export function dialogViewsFor(
  snapshot: MachineSnapshot,
  i18n: Translator,
): readonly Omit<DialogViewProps, "colours">[] {
  const { dialog } = snapshot.context;
  const access = dialog === undefined ? [] : [dialogViewOf(dialog, i18n)];
  const depleted = batteryDepletedDialog(snapshot)
    ? [{ title: "", message: messageText("batteryDepleted", i18n), password: undefined }]
    : [];
  return [...access, ...depleted];
}
