import { Show } from "solid-js";

import { createHotspotHandlers } from "./hotspot-handlers.js";
import styles from "./Hotspot.module.css";

import type { LayoutElement } from "../layout.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link Hotspot}. */
export interface HotspotProps {
  /** The generated layout element that defines position, size and shape. */
  readonly element: LayoutElement;
  /** Accessible name of the control (from the i18n catalogue). */
  readonly label: string;
  /** Draws the outline and the element ID, for the layout developer page. */
  readonly debug?: boolean;
  /** The control is pressed (primary pointer button or touch down, or Space/Enter key down). */
  readonly onDown?: () => void;
  /** The control is released (also when the pointer left the hotspot, was cancelled or focus was lost). */
  readonly onUp?: () => void;
  /** The control is activated (completed click or tap, Space/Enter, or assistive technology). */
  readonly onClick?: () => void;
}

/**
 * An invisible `<button>` placed over a control of the device art from a
 * layout element. It reports separate `down` and `up` events (L15-CTL-060) and
 * `click`. The pointer is captured on press so `up` fires even when the
 * pointer leaves the hotspot; Space and Enter produce `down`, `up` and `click`.
 * Only a focus ring is visible, unless `debug` is set.
 */
export const Hotspot: Component<HotspotProps> = (props) => {
  const handlers = createHotspotHandlers({
    onDown: () => props.onDown?.(),
    onUp: () => props.onUp?.(),
    onClick: () => props.onClick?.(),
  });

  const hotspotStyle = (): JSX.CSSProperties => {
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
      class={styles["hotspot"]}
      data-debug={props.debug === true ? "true" : undefined}
      style={hotspotStyle()}
      aria-label={props.label}
      data-element-id={props.element.id}
      onPointerDown={handlers.onPointerDown}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onLostPointerCapture={handlers.onLostPointerCapture}
      onClick={handlers.onClick}
      onKeyDown={handlers.onKeyDown}
      onKeyUp={handlers.onKeyUp}
      onBlur={handlers.onBlur}
    >
      <Show when={props.debug === true}>
        <span class={styles["debugLabel"]} aria-hidden="true">
          {props.element.id}
        </span>
      </Show>
    </button>
  );
};
