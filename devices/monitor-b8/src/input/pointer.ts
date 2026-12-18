import type { StageSize } from "@openresus/device-sdk/stage";

/** The screen rectangle on the page, as the browser reports it (the box of the sub-stage surface). */
export interface PageRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** A point of the screen in logical px (B8-CTL-020). */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * One axis of the mapping: the share of the extent that the pointer hit, times the logical size,
 * to the nearest whole px. A point inside the extent stays inside the surface (the last half px is
 * px `size - 1`); a point outside maps outside it, even by a hair.
 */
function logicalPx(offset: number, extent: number, size: number): number {
  const scaled = (offset / extent) * size;
  if (offset >= 0 && offset <= extent) {
    return Math.min(Math.round(scaled), size - 1);
  }
  return Math.floor(scaled);
}

/**
 * Maps the position of a pointer to logical px of the screen (B8-CTL-020): the share of the
 * rectangle it hit, times the logical size, to the nearest whole px. It reads only the ratio, so the
 * scale of the stage does not matter. A point outside the rectangle maps outside the surface
 * (negative or beyond the size), where no target is.
 *
 * @param rect - The rectangle of the screen on the page.
 * @param clientX - The pointer position on the page.
 * @param clientY - The pointer position on the page.
 * @param surface - The logical size of the screen.
 * @returns The point, or `undefined` while the rectangle has no size.
 */
export function pointOnScreen(
  rect: PageRect,
  clientX: number,
  clientY: number,
  surface: StageSize,
): ScreenPoint | undefined {
  if (!(rect.width > 0) || !(rect.height > 0)) {
    return undefined;
  }
  return {
    x: logicalPx(clientX - rect.left, rect.width, surface.width),
    y: logicalPx(clientY - rect.top, rect.height, surface.height),
  };
}

/** The point of a touch that was cancelled: outside the screen, so it runs no function (B8-CTL-023). */
export const CANCELLED_TOUCH: ScreenPoint = { x: -1, y: -1 };

/** Follows which pointer is down (B8-CTL-025). */
export interface TouchTracker {
  /** A pointer goes down; `false` while another pointer is down. */
  readonly press: (pointerId: number) => boolean;
  /** A pointer comes up; `false` for a pointer that is not the one that is down. */
  readonly release: (pointerId: number) => boolean;
}

/**
 * Creates the tracker of the one touch at a time (B8-CTL-025, OQ-1005): while a pointer is down a
 * second pointer has no effect until the first is released.
 *
 * @returns The tracker.
 */
export function createTouchTracker(): TouchTracker {
  let down: number | undefined;
  return {
    press(pointerId: number): boolean {
      if (down !== undefined) {
        return false;
      }
      down = pointerId;
      return true;
    },
    release(pointerId: number): boolean {
      if (down !== pointerId) {
        return false;
      }
      down = undefined;
      return true;
    },
  };
}
