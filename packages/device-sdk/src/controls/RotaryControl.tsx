import { Show } from "solid-js";

import { createRotaryHandlers } from "./rotary-handlers.js";
import styles from "./RotaryControl.module.css";

import type { LayoutElement } from "../layout.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link RotaryControl}. */
export interface RotaryControlProps {
  /** The generated layout element that defines position and size of the dial. */
  readonly element: LayoutElement;
  /** Accessible name of the control (from the i18n catalogue). */
  readonly label: string;
  /** Radius of the press area as a share of the dial radius; defaults to 0.5 (OQ-201). */
  readonly centreRatio?: number;
  /** Draws the outline and the element ID, for the layout developer page. */
  readonly debug?: boolean;
  /** The dial turned by this many detents; positive is clockwise. */
  readonly onRotate?: (delta: number) => void;
  /** The dial centre was pressed. */
  readonly onPress?: () => void;
}

/**
 * A speed-dial style control placed over the device art from a layout element.
 *
 * It reports `rotate(delta)` for a mouse wheel step (one detent per wheel
 * event), a drag around the centre (one detent per 30 degrees) and Arrow
 * Up/Down while focused, and `press` for a click or tap on the centre and for
 * Enter while focused (L15-CTL-050, L15-CTL-051, L15-CTL-052). The component
 * only reports input; what a detent means is decided by the device's state
 * machine.
 */
export const RotaryControl: Component<RotaryControlProps> = (props) => {
  const handlers = createRotaryHandlers(
    {
      onRotate: (delta) => props.onRotate?.(delta),
      onPress: () => props.onPress?.(),
    },
    { centreRatio: () => props.centreRatio ?? 0.5 },
  );

  const dialStyle = (): JSX.CSSProperties => {
    const { x, y, width, height, shape } = props.element;
    const box: JSX.CSSProperties = {
      left: `${String(x)}px`,
      top: `${String(y)}px`,
      width: `${String(width)}px`,
      height: `${String(height)}px`,
    };
    // An ellipse is a border radius of half the box on each axis, written in px because device CSS has no percentages (UI-01).
    return shape === "ellipse"
      ? { ...box, "border-radius": `${String(width / 2)}px / ${String(height / 2)}px` }
      : box;
  };

  return (
    <button
      type="button"
      class={styles["dial"]}
      data-debug={props.debug === true ? "true" : undefined}
      style={dialStyle()}
      aria-label={props.label}
      data-element-id={props.element.id}
      onWheel={handlers.onWheel}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onLostPointerCapture={handlers.onLostPointerCapture}
      onClick={handlers.onClick}
      onKeyDown={handlers.onKeyDown}
    >
      <Show when={props.debug === true}>
        <span class={styles["debugLabel"]} aria-hidden="true">
          {props.element.id}
        </span>
      </Show>
    </button>
  );
};
