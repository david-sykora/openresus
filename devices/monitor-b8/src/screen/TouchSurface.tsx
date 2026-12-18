import { CANCELLED_TOUCH, createTouchTracker, pointOnScreen } from "../input/pointer.js";
import { SCREEN_SURFACE } from "./layout.js";
import styles from "./TouchSurface.module.css";

import type { ScreenPoint } from "../input/pointer.js";
import type { MonitorB8Event } from "../machine/index.js";
import type { Component } from "solid-js";

/** Props of {@link TouchSurface}. */
export interface TouchSurfaceProps {
  /** Sends an event to the machine. */
  readonly send: (event: MonitorB8Event) => void;
}

/**
 * The touch layer over the screen (B8-CTL-020, B8-CTL-061): a pointer press and release inside it
 * are mapped to logical px of the 1280 x 1024 screen and sent as the separate events `touch.press`
 * and `touch.release`; a click is never one event. One touch at a time (B8-CTL-025): a second
 * pointer has no effect until the first is released. The pointer is captured, so the release
 * arrives even when the pointer left the screen; a cancelled touch is a release outside the
 * screen, which runs no function (B8-CTL-023). It holds no device logic (UI-41).
 */
export const TouchSurface: Component<TouchSurfaceProps> = (props) => {
  const tracker = createTouchTracker();
  const releaseAt = (pointerId: number, point: ScreenPoint): void => {
    if (tracker.release(pointerId)) {
      props.send({ type: "touch.release", x: point.x, y: point.y });
    }
  };
  return (
    <div
      class={styles["surface"]}
      data-testid="monitor-b8-touch"
      onPointerDown={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const point = pointOnScreen(rect, event.clientX, event.clientY, SCREEN_SURFACE);
        if (event.button !== 0 || point === undefined || !tracker.press(event.pointerId)) {
          return;
        }
        event.currentTarget.setPointerCapture(event.pointerId);
        props.send({ type: "touch.press", x: point.x, y: point.y });
      }}
      onPointerUp={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        releaseAt(
          event.pointerId,
          pointOnScreen(rect, event.clientX, event.clientY, SCREEN_SURFACE) ?? CANCELLED_TOUCH,
        );
      }}
      onPointerCancel={(event) => {
        releaseAt(event.pointerId, CANCELLED_TOUCH);
      }}
      onLostPointerCapture={(event) => {
        releaseAt(event.pointerId, CANCELLED_TOUCH);
      }}
    />
  );
};
