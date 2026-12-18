import { createContext, createSignal, useContext } from "solid-js";

import type { ToastRequest, ToastTone } from "../../ui/Toast.js";
import type { Accessor } from "solid-js";

/** The one toast of the run screen: what is shown now and how a part of the screen shows another (MX-60). */
export interface Toasts {
  /** The message to show, or `undefined` for none; the host above the dock draws it. */
  readonly current: Accessor<ToastRequest | undefined>;
  /** Shows a message; it replaces the one that is shown and starts its own five seconds. */
  readonly show: (text: string, tone: ToastTone) => void;
}

/**
 * Creates the toasts of a run screen. Every call of `show` is a new request (a new `id`), so the same
 * text shown twice is shown twice.
 */
export function createToasts(): Toasts {
  const [current, setCurrent] = createSignal<ToastRequest | undefined>(undefined);
  let nextId = 1;
  return {
    current,
    show: (text: string, tone: ToastTone): void => {
      setCurrent({ id: nextId, text, tone });
      nextId += 1;
    },
  };
}

/** Toasts that are never shown, for a view drawn outside the run screen. */
export const NO_TOASTS: Toasts = {
  current: (): undefined => undefined,
  show: (): void => undefined,
};

/** The toasts of the nearest run screen. */
export const ToastsContext = createContext<Toasts>(NO_TOASTS);

/** Returns the toasts of the nearest run screen; none outside it. */
export function useToasts(): Toasts {
  return useContext(ToastsContext);
}
