import { createContext, createSignal, useContext } from "solid-js";

import type { Accessor } from "solid-js";

/**
 * Whether the panel "Monitor" is open (MX-74). The run screen creates it; the header chip opens the
 * panel, the panel closes itself.
 */
export interface MonitorPanelState {
  /** The panel is open. */
  readonly open: Accessor<boolean>;
  /** The chip opens the panel; the device data (the profile lists) is wanted from then on. */
  readonly show: () => void;
  /** Closes the panel. */
  readonly hide: () => void;
  /** The panel was opened once: the device data (the profile lists) is wanted. */
  readonly wanted: Accessor<boolean>;
}

/**
 * The state of the panel "Monitor" of one run screen.
 *
 * @returns The state: closed, nothing wanted.
 */
export function createMonitorPanelState(): MonitorPanelState {
  const [open, setOpen] = createSignal(false);
  const [wanted, setWanted] = createSignal(false);
  return {
    open,
    show: (): void => {
      setWanted(true);
      setOpen(true);
    },
    hide: (): void => {
      setOpen(false);
    },
    wanted,
  };
}

/** A panel that is never open, for content shown outside the run screen (the data is always wanted). */
export const NO_MONITOR_PANEL: MonitorPanelState = {
  open: (): boolean => false,
  show: (): void => undefined,
  hide: (): void => undefined,
  wanted: (): boolean => true,
};

/** The panel "Monitor" of the nearest run screen. */
export const MonitorPanelContext = createContext<MonitorPanelState>(NO_MONITOR_PANEL);

/** Returns the panel "Monitor" of the nearest run screen. */
export function useMonitorPanel(): MonitorPanelState {
  return useContext(MonitorPanelContext);
}
