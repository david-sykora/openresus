import { snapToScale, valueAtPoint, valueForKey } from "./fader-math.js";

import type { FaderOrientation, FaderScale } from "./fader-math.js";

/** What the gestures of a fader read and report; the {@link Fader} supplies it from its props. */
export interface FaderGestureSource {
  /** The box of the track now; `undefined` before it is mounted. */
  readonly trackRect: () => DOMRect | undefined;
  /** The range, the grid and the decimals now. */
  readonly scale: () => FaderScale;
  /** The orientation now. */
  readonly orientation: () => FaderOrientation;
  /** The large step now. */
  readonly largeStep: () => number;
  /** The value now. */
  readonly value: () => number;
  /** Whether the fader cannot be operated. */
  readonly disabled: () => boolean;
  /** A changed value. */
  readonly onInput: (value: number) => void;
  /** The final value. */
  readonly onCommit: (value: number) => void;
}

/** The handlers of the slider element. */
export interface FaderGestures {
  readonly onPointerDown: (event: PointerEvent) => void;
  readonly onPointerMove: (event: PointerEvent) => void;
  readonly onPointerUp: (event: PointerEvent) => void;
  readonly onPointerCancel: (event: PointerEvent) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
}

/** The pointer that is dragging the track, and the last value reported for the drag. */
interface DragState {
  pointerId: number | undefined;
  last: number;
}

/** The pointer handlers of a fader: press, move, release and cancel of one dragging pointer. */
function pointerHandlers(source: FaderGestureSource): Omit<FaderGestures, "onKeyDown"> {
  // `last` is set at every press before it is read.
  const drag: DragState = { pointerId: undefined, last: 0 };
  const follow = (event: PointerEvent): void => {
    const rect = source.trackRect();
    if (rect === undefined) {
      return;
    }
    const next = valueAtPoint(source.scale(), source.orientation(), rect, {
      x: event.clientX,
      y: event.clientY,
    });
    if (next !== drag.last) {
      drag.last = next;
      source.onInput(next);
    }
  };
  const end = (event: PointerEvent, atPoint: boolean): void => {
    if (drag.pointerId !== event.pointerId) {
      return;
    }
    if (atPoint) {
      follow(event);
    }
    drag.pointerId = undefined;
    source.onCommit(drag.last);
  };
  return {
    onPointerDown: (event: PointerEvent): void => {
      if (source.disabled() || event.button !== 0) {
        return;
      }
      if (event.currentTarget instanceof HTMLElement) {
        event.currentTarget.setPointerCapture(event.pointerId);
      }
      drag.pointerId = event.pointerId;
      drag.last = snapToScale(source.scale(), source.value());
      follow(event);
    },
    onPointerMove: (event: PointerEvent): void => {
      if (drag.pointerId === event.pointerId) {
        follow(event);
      }
    },
    onPointerUp: (event: PointerEvent): void => {
      end(event, true);
    },
    onPointerCancel: (event: PointerEvent): void => {
      end(event, false);
    },
  };
}

/** The key handler of a fader: reports and commits the value a key leads to, when it is another value. */
function keyHandler(source: FaderGestureSource): (event: KeyboardEvent) => void {
  return (event: KeyboardEvent): void => {
    if (source.disabled()) {
      return;
    }
    const current = source.value();
    const next = valueForKey(source.scale(), source.largeStep(), event.key, current);
    if (next === undefined) {
      return;
    }
    event.preventDefault();
    if (next !== current) {
      source.onInput(next);
      source.onCommit(next);
    }
  };
}

/**
 * Builds the pointer and keyboard handlers of a fader (MX-01). A press sets the value at the point
 * and captures the pointer; a move reports every changed value through `onInput`; a release (or a
 * cancel of the browser, which ends the drag the same way) commits the last value. A key press
 * reports and commits the value it leads to, when that differs from the value now.
 */
export function createFaderGestures(source: FaderGestureSource): FaderGestures {
  return { ...pointerHandlers(source), onKeyDown: keyHandler(source) };
}
