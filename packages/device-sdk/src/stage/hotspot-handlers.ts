import type { JSX } from "solid-js";

/** The events a hotspot reports; the callbacks are read on every event, so they may change. */
export interface HotspotCallbacks {
  readonly onDown: () => void;
  readonly onUp: () => void;
  readonly onClick: () => void;
}

/** The DOM event handlers of a hotspot button. */
export interface HotspotHandlers {
  readonly onPointerDown: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerUp: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerCancel: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onLostPointerCapture: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onClick: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
  readonly onKeyDown: JSX.EventHandler<HTMLButtonElement, KeyboardEvent>;
  readonly onKeyUp: JSX.EventHandler<HTMLButtonElement, KeyboardEvent>;
  readonly onBlur: JSX.EventHandler<HTMLButtonElement, FocusEvent>;
}

type PressSource = "pointer" | "keyboard";

interface ActivePress {
  readonly source: PressSource;
  readonly pointerId: number | undefined;
}

/** Tracks the one press that may be in progress and reports its start and end. */
interface PressTracker {
  /** Starts a press and reports `down`; returns false (and reports nothing) when one is in progress. */
  readonly begin: (press: ActivePress) => boolean;
  /** Ends the press in progress and reports `up`; does nothing when there is none. */
  readonly end: () => void;
  /** The press in progress, if any. */
  readonly current: () => ActivePress | undefined;
}

const PRIMARY_BUTTON = 0;
const ACTIVATION_KEYS: readonly string[] = [" ", "Enter"];

function isActivationKey(key: string): boolean {
  return ACTIVATION_KEYS.includes(key);
}

function createPressTracker(callbacks: HotspotCallbacks): PressTracker {
  let pressed: ActivePress | undefined;
  return {
    begin: (press: ActivePress): boolean => {
      if (pressed !== undefined) {
        return false;
      }
      pressed = press;
      callbacks.onDown();
      return true;
    },
    end: (): void => {
      if (pressed !== undefined) {
        pressed = undefined;
        callbacks.onUp();
      }
    },
    current: (): ActivePress | undefined => pressed,
  };
}

/**
 * Builds the event handlers that turn pointer, keyboard and click events of a
 * button into `down`, `up` and `click` (L15-CTL-060).
 *
 * - Pointer: the primary button (or a touch or pen contact) starts a press and
 *   captures the pointer, so `up` is reported even when the pointer leaves the
 *   button; cancel and lost capture also end the press. One press at a time.
 * - Keyboard: Space and Enter start a press on key down (repeats are ignored)
 *   and end it with `up` then `click` on key up; losing focus ends it with `up`
 *   only. The browser's own click for these keys is suppressed.
 * - A click without a press in progress and without a pointer click count
 *   (`detail` 0, as sent by assistive technology) is reported as `down`, `up`,
 *   `click`.
 */
export function createHotspotHandlers(callbacks: HotspotCallbacks): HotspotHandlers {
  const press = createPressTracker(callbacks);

  const onPointerDown: HotspotHandlers["onPointerDown"] = (event) => {
    const started =
      event.button === PRIMARY_BUTTON &&
      press.begin({ source: "pointer", pointerId: event.pointerId });
    if (started) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
  };

  const endPointerPress: HotspotHandlers["onPointerUp"] = (event) => {
    const current = press.current();
    if (current?.source === "pointer" && current.pointerId === event.pointerId) {
      press.end();
    }
  };

  const onClick: HotspotHandlers["onClick"] = (event) => {
    if (event.detail === 0 && press.current() === undefined) {
      callbacks.onDown();
      callbacks.onUp();
    }
    callbacks.onClick();
  };

  const onKeyDown: HotspotHandlers["onKeyDown"] = (event) => {
    if (isActivationKey(event.key)) {
      event.preventDefault();
      if (!event.repeat) {
        press.begin({ source: "keyboard", pointerId: undefined });
      }
    }
  };

  const onKeyUp: HotspotHandlers["onKeyUp"] = (event) => {
    if (isActivationKey(event.key)) {
      event.preventDefault();
      if (press.current()?.source === "keyboard") {
        press.end();
        callbacks.onClick();
      }
    }
  };

  const onBlur: HotspotHandlers["onBlur"] = () => {
    if (press.current()?.source === "keyboard") {
      press.end();
    }
  };

  return {
    onPointerDown,
    onPointerUp: endPointerPress,
    onPointerCancel: endPointerPress,
    onLostPointerCapture: endPointerPress,
    onClick,
    onKeyDown,
    onKeyUp,
    onBlur,
  };
}
