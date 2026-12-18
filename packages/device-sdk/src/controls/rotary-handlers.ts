import {
  DEFAULT_CENTRE_RATIO,
  angleOf,
  createDragTracker,
  isWithinRadius,
} from "./rotary-geometry.js";

import type { JSX } from "solid-js";

/** What the dial reports. The callbacks are read on every event, so they may change. */
export interface RotaryCallbacks {
  /** The dial turned by `delta` detents; positive is clockwise. */
  readonly onRotate: (delta: number) => void;
  /** The dial centre was pressed. */
  readonly onPress: () => void;
}

/** The DOM event handlers of the dial button. */
export interface RotaryHandlers {
  readonly onWheel: JSX.EventHandler<HTMLButtonElement, WheelEvent>;
  readonly onPointerDown: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerMove: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerUp: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerCancel: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onLostPointerCapture: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onClick: JSX.EventHandler<HTMLButtonElement, MouseEvent>;
  readonly onKeyDown: JSX.EventHandler<HTMLButtonElement, KeyboardEvent>;
}

/** Options of {@link createRotaryHandlers}. */
export interface RotaryHandlerOptions {
  /** Radius of the press area as a share of the dial radius, read on every event. */
  readonly centreRatio?: () => number;
}

const PRIMARY_BUTTON = 0;

/** Where a pointer event lies relative to the dial centre, in client px. */
interface DialPoint {
  readonly dx: number;
  readonly dy: number;
  readonly inCentre: boolean;
}

function locate(element: HTMLElement, event: MouseEvent, centreRatio: number): DialPoint {
  const box = element.getBoundingClientRect();
  const dx = event.clientX - (box.left + box.width / 2);
  const dy = event.clientY - (box.top + box.height / 2);
  const centreRadius = (Math.min(box.width, box.height) / 2) * centreRatio;
  return { dx, dy, inCentre: isWithinRadius(dx, dy, centreRadius) };
}

/** One detent per wheel event: down is clockwise. Events without vertical movement are ignored. */
function handleWheel(event: WheelEvent, callbacks: RotaryCallbacks): void {
  if (event.deltaY !== 0) {
    event.preventDefault();
    callbacks.onRotate(event.deltaY > 0 ? 1 : -1);
  }
}

/** Handles the keys of a focused dial: Arrow Up and Down rotate, Enter presses. */
function handleKey(event: KeyboardEvent, callbacks: RotaryCallbacks): void {
  switch (event.key) {
    case "ArrowUp":
      event.preventDefault();
      callbacks.onRotate(-1);
      break;
    case "ArrowDown":
      event.preventDefault();
      callbacks.onRotate(1);
      break;
    case "Enter":
      event.preventDefault();
      if (!event.repeat) {
        callbacks.onPress();
      }
      break;
    default:
      break;
  }
}

/**
 * Builds the handlers that turn wheel, pointer, click and keyboard input on a
 * dial into `rotate` and `press` (L15-CTL-050, L15-CTL-051, L15-CTL-052).
 *
 * - Wheel: one detent per wheel event (down is clockwise, +1); events without
 *   vertical movement are ignored.
 * - Drag: a press outside the centre starts a drag with pointer capture; one
 *   detent per 30 degrees of turn around the centre, clockwise is +1.
 * - Press: a click or tap inside the centre, and a click from assistive
 *   technology (no pointer position). A click that ends a drag is ignored.
 * - Keyboard: Arrow Up is -1, Arrow Down is +1, Enter presses (key repeat is
 *   ignored for Enter).
 *
 * @param callbacks - Receives the rotate and press events.
 * @param options - Optional press-area size.
 * @returns The event handlers for the dial element.
 */
export function createRotaryHandlers(
  callbacks: RotaryCallbacks,
  options: RotaryHandlerOptions = {},
): RotaryHandlers {
  const tracker = createDragTracker();
  let activePointer: number | undefined;
  let ignoreClick = false;
  const ratio = (): number => options.centreRatio?.() ?? DEFAULT_CENTRE_RATIO;

  const endDragOf = (event: PointerEvent): void => {
    if (event.pointerId === activePointer) {
      tracker.end();
      activePointer = undefined;
    }
  };

  return {
    onWheel: (event): void => {
      handleWheel(event, callbacks);
    },
    onPointerDown: (event): void => {
      if (event.button !== PRIMARY_BUTTON || activePointer !== undefined) {
        return;
      }
      const point = locate(event.currentTarget, event, ratio());
      ignoreClick = !point.inCentre;
      if (!point.inCentre) {
        activePointer = event.pointerId;
        event.currentTarget.setPointerCapture(event.pointerId);
        tracker.begin(angleOf(point.dx, point.dy));
      }
    },
    onPointerMove: (event): void => {
      if (event.pointerId !== activePointer) {
        return;
      }
      const { dx, dy } = locate(event.currentTarget, event, ratio());
      const detents = tracker.move(angleOf(dx, dy));
      if (detents !== 0) {
        callbacks.onRotate(detents);
      }
    },
    onPointerUp: endDragOf,
    onPointerCancel: endDragOf,
    onLostPointerCapture: endDragOf,
    onClick: (event): void => {
      if (ignoreClick) {
        ignoreClick = false;
        return;
      }
      // A click without pointer position (detail 0) comes from assistive technology or a key.
      if (event.detail === 0 || locate(event.currentTarget, event, ratio()).inCentre) {
        callbacks.onPress();
      }
    },
    onKeyDown: (event): void => {
      handleKey(event, callbacks);
    },
  };
}
