import { angleOf, shortestTurn } from "@openresus/device-sdk/controls";

import type { JSX } from "solid-js";

/** Degrees of drag around the centre that make one detent of the mode knob (D3-CTL-061). */
export const MODE_KNOB_DETENT_DEGREES = 45;

const PRIMARY_BUTTON = 0;

/** What the mode knob reports: `1` clockwise or `-1` counter-clockwise, once per detent. */
export type DetentSink = (delta: -1 | 1) => void;

/** The DOM event handlers of the mode knob body. */
export interface ModeKnobHandlers {
  readonly onWheel: JSX.EventHandler<HTMLButtonElement, WheelEvent>;
  readonly onPointerDown: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerMove: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerUp: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onPointerCancel: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onLostPointerCapture: JSX.EventHandler<HTMLButtonElement, PointerEvent>;
  readonly onKeyDown: JSX.EventHandler<HTMLButtonElement, KeyboardEvent>;
}

/** Sends one detent per unit of the count: a drag across several detents in one move is several events. */
function sendDetents(count: number, sink: DetentSink): void {
  const delta = count > 0 ? 1 : -1;
  for (let step = 0; step < Math.abs(count); step += 1) {
    sink(delta);
  }
}

/** The angle of a pointer event around the centre of the element, in degrees, clockwise (the y axis points down). */
function pointerAngle(element: HTMLElement, event: MouseEvent): number {
  const box = element.getBoundingClientRect();
  return angleOf(
    event.clientX - (box.left + box.width / 2),
    event.clientY - (box.top + box.height / 2),
  );
}

/**
 * Builds the handlers of the body of the mode knob (D3-CTL-061, D3-CTL-062, D3-CTL-064): one wheel
 * event is one detent (down is clockwise); a drag around the centre is one detent per 45 degrees,
 * clockwise positive, built on `angleOf` and `shortestTurn` of the device SDK; Arrow Right and Down
 * turn one detent clockwise, Arrow Left and Up one detent counter-clockwise. A click on the body
 * sends nothing: the knob cannot be pressed. Where a detent leads, and that a rotate beyond the end
 * does nothing, is decided by the machine (D3-CTL-063).
 *
 * @param sink - Receives one call per detent.
 * @returns The handlers for the knob element.
 */
export function createModeKnobHandlers(sink: DetentSink): ModeKnobHandlers {
  let activePointer: number | undefined;
  let lastAngle = 0;
  let accumulated = 0;

  const endDrag = (event: PointerEvent): void => {
    if (event.pointerId === activePointer) {
      activePointer = undefined;
      accumulated = 0;
    }
  };

  return {
    onWheel: (event): void => {
      if (event.deltaY !== 0) {
        event.preventDefault();
        sink(event.deltaY > 0 ? 1 : -1);
      }
    },
    onPointerDown: (event): void => {
      if (event.button !== PRIMARY_BUTTON || activePointer !== undefined) {
        return;
      }
      activePointer = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      lastAngle = pointerAngle(event.currentTarget, event);
      accumulated = 0;
    },
    onPointerMove: (event): void => {
      if (event.pointerId !== activePointer) {
        return;
      }
      const angle = pointerAngle(event.currentTarget, event);
      accumulated += shortestTurn(lastAngle, angle);
      lastAngle = angle;
      const detents = Math.trunc(accumulated / MODE_KNOB_DETENT_DEGREES);
      accumulated -= detents * MODE_KNOB_DETENT_DEGREES;
      sendDetents(detents, sink);
    },
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onLostPointerCapture: endDrag,
    onKeyDown: (event): void => {
      switch (event.key) {
        case "ArrowRight":
        case "ArrowDown":
          event.preventDefault();
          sink(1);
          break;
        case "ArrowLeft":
        case "ArrowUp":
          event.preventDefault();
          sink(-1);
          break;
        default:
          break;
      }
    },
  };
}
