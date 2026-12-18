import { createContext, createSignal, useContext } from "solid-js";

import { closeOpenModals } from "../../ui/modal-stack.js";

import type { Accessor } from "solid-js";

/**
 * Whether the Pacing dialog is open (MX-33, MX-34). The header chip and the row of the rhythm
 * column open it; nothing else does, and it never opens by itself. It lives in the run screen,
 * which draws the dialog once for every view.
 */
export interface PacingDialogState {
  readonly open: Accessor<boolean>;
  readonly setOpen: (open: boolean) => void;
}

/** Creates the state: closed. */
export function createPacingDialogState(): PacingDialogState {
  const [open, setOpen] = createSignal(false);
  return { open, setOpen };
}

/** The state of the nearest run screen; `undefined` for a row shown outside it. */
export const PacingDialogStateContext = createContext<PacingDialogState | undefined>(undefined);

/** Returns the state of the nearest run screen, if there is one. */
export function usePacingDialogState(): PacingDialogState | undefined {
  return useContext(PacingDialogStateContext);
}

/**
 * Opens the dialog for a tap on the header chip (MX-34). An open surface is asked to close first;
 * when it refuses (a dialog with unsaved work) nothing happens.
 *
 * @param state - The state of the run screen.
 */
export function showPacingDialog(state: PacingDialogState): void {
  if (closeOpenModals()) {
    state.setOpen(true);
  }
}
