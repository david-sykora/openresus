import type { TranslationKey } from "@openresus/i18n";

import type { AccessMode, MonitorD3Event } from "../machine/events.js";

/** One answer of a dialog on a soft key (D3-SCR-081): the slot (0 `soft1` to 2 `soft3`), its label and what it does. */
export interface DialogAnswer {
  readonly slot: 0 | 1 | 2;
  readonly labelKey: TranslationKey;
  readonly event: MonitorD3Event;
}

/**
 * A dialog with a message and answers on the soft keys (D3-SCR-080, D3-SCR-081): the panel frame
 * with the title of its owner, the message centred on y 290, the focused answer drawn `selected`.
 * `focus` is the index in `answers`, which are in slot order.
 */
export interface AnswerDialog {
  readonly kind: "answers";
  readonly titleKey: TranslationKey;
  readonly messageKey: TranslationKey;
  readonly answers: readonly DialogAnswer[];
  readonly focus: number;
}

/** The keys of the password dialog in the order of the knob (D3-PWR-073). */
export const PASSWORD_KEYS = [
  "0",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "del",
  "ok",
  "cancel",
] as const;

/** A key of the password dialog. */
export type PasswordKey = (typeof PASSWORD_KEYS)[number];

/** The password dialog: the digits entered so far and the focused key. */
export interface PasswordDialog {
  readonly kind: "password";
  readonly target: AccessMode;
  readonly digits: string;
  /** The index of the focused key in {@link PASSWORD_KEYS}. */
  readonly focus: number;
}

/**
 * The sync source dialog (D3-SYN-021): the buttons `Local`, `Remote` and `Exit`, operated with the
 * navigation knob only; the soft keys are blank. `focus` is the index of the focused button.
 */
export interface SyncSourceDialog {
  readonly kind: "syncSource";
  readonly focus: number;
}

/** A dialog that takes the knob (D3-SCR-081, D3-PWR-073, D3-SYN-021). */
export type DialogState = AnswerDialog | PasswordDialog | SyncSourceDialog;

/** The most digits the password field takes (D3-PWR-073). */
export const PASSWORD_LENGTH = 4;
