import type { Translator } from "@openresus/i18n";

import { PASSWORD_KEYS } from "../dialogs/dialog-types.js";
import { SYNC_SOURCE_BUTTONS } from "../dialogs/sync-dialogs.js";
import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { boxOf } from "./layout.js";

import type { PasswordDialog, PasswordKey, SyncSourceDialog } from "../dialogs/dialog-types.js";
import type { Box } from "./layout.js";

/**
 * What a dialog draws (D3-SCR-080): the title, the message lines or the password field and keys, as
 * plain data.
 */

/** The message lines of a dialog are 34 px apart and centred as a block on y 290 (D3-SCR-080). */
export const DIALOG_LINE_PITCH = 34;
export const DIALOG_CENTRE_Y = 290;
/** A line of the message holds at most this many characters: the wrap of a message of up to three lines. */
const LINE_CHARS = 40;
const MAX_LINES = 3;

/**
 * Wraps a message into at most three lines at word boundaries (D3-SCR-080).
 *
 * @param text - The message.
 * @returns The lines, the last one holding the rest.
 */
export function wrapMessage(text: string): readonly string[] {
  const lines = text.split(" ").reduce<string[]>((acc, word) => {
    const last = acc.at(-1);
    if (
      last === undefined ||
      (last.length + 1 + word.length > LINE_CHARS && acc.length < MAX_LINES)
    ) {
      return [...acc, word];
    }
    return [...acc.slice(0, -1), `${last} ${word}`];
  }, []);
  return lines;
}

/**
 * The centre y of each line of a message of n lines: 34 px apart, the block centred on y 290.
 *
 * @param count - The number of lines.
 * @returns The centre y of each line, top to bottom.
 */
export function lineCentresOf(count: number): readonly number[] {
  return Array.from(
    { length: count },
    (_unused, index) => DIALOG_CENTRE_Y + (index - (count - 1) / 2) * DIALOG_LINE_PITCH,
  );
}

/** A key of the password dialog as drawn. */
export interface PasswordKeyView {
  readonly key: PasswordKey;
  readonly box: Box;
  readonly label: string;
  readonly focused: boolean;
}

/** The password dialog as drawn: the label and field of row 1, the keys of rows 2 and 3. */
export interface PasswordView {
  readonly fieldLabel: string;
  readonly labelX: number;
  readonly field: Box;
  readonly stars: string;
  readonly keys: readonly PasswordKeyView[];
}

/** The rows of the password dialog: pitch 48, items 40, from y 236 (D3-SCR-068 for three rows). */
const ROW_TOPS = [236, 284, 332] as const;
const ROW_HEIGHT = 40;
const DIGIT_WIDTH = 58;
const DIGIT_PITCH = 66;
const DIGIT_LEFT = 61;
const FIELD_BOX = boxOf(226, ROW_TOPS[0], 360, ROW_TOPS[0] + ROW_HEIGHT - 1);
const FIELD_LABEL_X = 67;
const ACTION_BOXES: Readonly<Record<"del" | "ok" | "cancel", readonly [number, number]>> = {
  del: [61, 176],
  ok: [421, 536],
  cancel: [605, 720],
};

/** The box of a key of the password dialog. */
function keyBoxOf(key: PasswordKey): Box {
  if (key === "del" || key === "ok" || key === "cancel") {
    const [left, right] = entryOf(ACTION_BOXES, key);
    return boxOf(left, ROW_TOPS[2], right, ROW_TOPS[2] + ROW_HEIGHT - 1);
  }
  const left = DIGIT_LEFT + Number(key) * DIGIT_PITCH;
  return boxOf(left, ROW_TOPS[1], left + DIGIT_WIDTH - 1, ROW_TOPS[1] + ROW_HEIGHT - 1);
}

/** The text on a key: the digit itself, or the label of `DEL`, `OK` or `Cancel`. */
function keyLabelOf(key: PasswordKey, i18n: Translator): string {
  if (key === "del") {
    return plainText(i18n, "device.monitorD3.screen.passwordDel");
  }
  if (key === "ok") {
    return plainText(i18n, "device.monitorD3.screen.passwordOk");
  }
  return key === "cancel" ? plainText(i18n, "device.monitorD3.screen.passwordCancel") : key;
}

/**
 * The view of the password dialog (D3-PWR-073).
 *
 * @param dialog - The dialog state.
 * @param i18n - The translator of the screen language.
 * @returns The field and the keys.
 */
export function passwordViewOf(dialog: PasswordDialog, i18n: Translator): PasswordView {
  return {
    fieldLabel: plainText(i18n, "device.monitorD3.screen.enterPassword"),
    labelX: FIELD_LABEL_X,
    field: FIELD_BOX,
    stars: "*".repeat(dialog.digits.length),
    keys: PASSWORD_KEYS.map((key, index) => ({
      key,
      box: keyBoxOf(key),
      label: keyLabelOf(key, i18n),
      focused: index === dialog.focus,
    })),
  };
}

/** A button of the sync source dialog as drawn. */
export interface SyncSourceKeyView {
  readonly key: string;
  readonly box: Box;
  readonly label: string;
  readonly focused: boolean;
}

/** The sync source dialog as drawn (D3-SYN-021): `Local` and `Remote` side by side, `Exit` below. */
export interface SyncSourceView {
  readonly keys: readonly SyncSourceKeyView[];
}

/** The boxes of `Local`, `Remote` and `Exit`: menu items placed by the owner (D3-SCR-080, D3-SCR-069), the columns of the grid with `Exit` centred below. */
const SYNC_SOURCE_BOXES: readonly Box[] = [
  boxOf(61, 252, 360, 291),
  boxOf(421, 252, 720, 291),
  boxOf(241, 308, 540, 347),
];

/**
 * The view of the sync source dialog (D3-SYN-021, OQ-2445).
 *
 * @param dialog - The dialog state.
 * @param i18n - The translator of the screen language.
 * @returns The three buttons with the focus.
 */
export function syncSourceViewOf(dialog: SyncSourceDialog, i18n: Translator): SyncSourceView {
  return {
    keys: SYNC_SOURCE_BUTTONS.map((button, index) => ({
      key: String(index),
      box: SYNC_SOURCE_BOXES.at(index) ?? SYNC_SOURCE_BOXES[0] ?? boxOf(0, 0, 0, 0),
      label: plainText(i18n, button.labelKey),
      focused: index === dialog.focus,
    })),
  };
}
