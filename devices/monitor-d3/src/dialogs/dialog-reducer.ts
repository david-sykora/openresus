import { PASSWORD_KEYS, PASSWORD_LENGTH } from "./dialog-types.js";
import { SYNC_SOURCE_BUTTONS } from "./sync-dialogs.js";

import type { MonitorD3Event } from "../machine/events.js";
import type {
  AnswerDialog,
  DialogState,
  PasswordDialog,
  PasswordKey,
  SyncSourceDialog,
} from "./dialog-types.js";

/** What one input did to the dialog (D3-SCR-081, D3-PWR-073, D3-PWR-074). */
export interface DialogStep {
  /** The dialog after the input; the owner's event closes it. */
  readonly dialog: DialogState;
  /** The events raised, in order. */
  readonly events: readonly MonitorD3Event[];
  readonly effect: boolean;
}

/** The number of things the knob moves between in a dialog. */
function countOf(dialog: DialogState): number {
  switch (dialog.kind) {
    case "answers":
      return dialog.answers.length;
    case "password":
      return PASSWORD_KEYS.length;
    case "syncSource":
      return SYNC_SOURCE_BUTTONS.length;
  }
}

/**
 * One detent in a dialog (MN24, D3-SCR-081, D3-PWR-073): the focus moves to the next or previous
 * answer or key and wraps.
 *
 * @param dialog - The open dialog.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns The dialog with the new focus; the same one when there is nothing to move to.
 */
export function rotateDialog(dialog: DialogState, delta: -1 | 1): DialogStep {
  const count = countOf(dialog);
  const focus = (dialog.focus + delta + count) % count;
  return focus === dialog.focus
    ? { dialog, events: [], effect: false }
    : { dialog: { ...dialog, focus }, events: [], effect: true };
}

/** A press on an answer acts like its soft key (D3-SCR-081). */
function pressAnswer(dialog: AnswerDialog): DialogStep {
  const answer = dialog.answers.at(dialog.focus);
  return {
    dialog,
    events: answer === undefined ? [] : [answer.event],
    effect: answer !== undefined,
  };
}

/** A press on a button of the sync source dialog acts like that button (D3-SYN-022). */
function pressSyncSource(dialog: SyncSourceDialog): DialogStep {
  const button = SYNC_SOURCE_BUTTONS.at(dialog.focus);
  return {
    dialog,
    events: button === undefined ? [] : [button.event],
    effect: button !== undefined,
  };
}

/** `OK`: the four digits equal to the password enter the mode, any other entry empties the field (D3-PWR-074). */
function pressOk(dialog: PasswordDialog, password: string): DialogStep {
  return dialog.digits === password
    ? {
        dialog,
        events: [{ type: "access.granted", mode: dialog.target }],
        effect: true,
      }
    : { dialog: { ...dialog, digits: "" }, events: [], effect: true };
}

/**
 * A press of the navigation knob in a dialog (MN24, D3-SCR-081, D3-PWR-073, D3-PWR-074): an answer
 * runs its event; a password key enters its digit (at most four), empties the field, tries the
 * password or cancels.
 *
 * @param dialog - The open dialog.
 * @param password - `manual.therapyPassword` of the profile in force (D3-SET-031).
 * @returns What the press did.
 */
export function pressDialog(dialog: DialogState, password: string): DialogStep {
  if (dialog.kind === "answers") {
    return pressAnswer(dialog);
  }
  if (dialog.kind === "syncSource") {
    return pressSyncSource(dialog);
  }
  return pressPasswordKey(dialog, PASSWORD_KEYS.at(dialog.focus), password);
}

/** A press on a key of the password dialog (D3-PWR-073, D3-PWR-074). */
function pressPasswordKey(
  dialog: PasswordDialog,
  key: PasswordKey | undefined,
  password: string,
): DialogStep {
  if (key === undefined) {
    return { dialog, events: [], effect: false };
  }
  if (key === "del") {
    return { dialog: { ...dialog, digits: "" }, events: [], effect: true };
  }
  if (key === "ok") {
    return pressOk(dialog, password);
  }
  if (key === "cancel") {
    return { dialog, events: [{ type: "dialog.close" }], effect: true };
  }
  return dialog.digits.length >= PASSWORD_LENGTH
    ? { dialog, events: [], effect: false }
    : { dialog: { ...dialog, digits: `${dialog.digits}${key}` }, events: [], effect: true };
}
