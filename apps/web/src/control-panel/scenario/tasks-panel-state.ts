import { createSignal } from "solid-js";

import type { Accessor } from "solid-js";

/**
 * Whether the panel "Tasks" is open (MX-20, MX-95). The run screen creates it, so the button of the
 * phase strip and "Edit in the scenario" of the debriefing open the same panel.
 */
export interface TasksPanelState {
  /** The panel is open. */
  readonly open: Accessor<boolean>;
  /** Opens the panel. */
  readonly show: () => void;
  /** Closes the panel. */
  readonly hide: () => void;
}

/**
 * The state of the panel "Tasks" of one run screen.
 *
 * @returns The state: closed.
 */
export function createTasksPanelState(): TasksPanelState {
  const [open, setOpen] = createSignal(false);
  return {
    open,
    show: (): void => {
      setOpen(true);
    },
    hide: (): void => {
      setOpen(false);
    },
  };
}
