import type { LayoutElement } from "@openresus/device-sdk";

import { createModeKnobHandlers } from "./mode-knob-input.js";
import styles from "./ModeKnob.module.css";

import type { MonitorD3Event } from "../machine/index.js";
import type { Component, JSX } from "solid-js";

/** Props of {@link ModeKnob}. */
export interface ModeKnobProps {
  /** The `modeKnob` element of the layout (the ellipse of the knob body). */
  readonly element: LayoutElement;
  /** Accessible name of the control (from the catalogue, D3-CTL-014). */
  readonly label: string;
  /** Sends an event to the machine. */
  readonly send: (event: MonitorD3Event) => void;
}

/** The box and the ellipse of the knob body in stage px; an ellipse is a border radius of half the box, in px because device CSS has no percentages (UI-01). */
function bodyStyle(element: LayoutElement): JSX.CSSProperties {
  const { x, y, width, height } = element;
  return {
    left: `${String(x)}px`,
    top: `${String(y)}px`,
    width: `${String(width)}px`,
    height: `${String(height)}px`,
    "border-radius": `${String(width / 2)}px / ${String(height / 2)}px`,
  };
}

/**
 * The body of the mode knob (D3-CTL-061, D3-CTL-062, D3-CTL-064): a button over the knob that turns
 * one detent per wheel event, per 45 degrees of drag around its centre and per arrow key, and
 * sends nothing for a click. It sends `modeKnob.rotate`; the machine decides where a detent leads.
 */
export const ModeKnob: Component<ModeKnobProps> = (props) => {
  const handlers = createModeKnobHandlers((delta) => {
    props.send({ type: "modeKnob.rotate", delta });
  });
  return (
    <button
      type="button"
      class={styles["body"]}
      style={bodyStyle(props.element)}
      aria-label={props.label}
      data-element-id={props.element.id}
      onWheel={handlers.onWheel}
      onPointerDown={handlers.onPointerDown}
      onPointerMove={handlers.onPointerMove}
      onPointerUp={handlers.onPointerUp}
      onPointerCancel={handlers.onPointerCancel}
      onLostPointerCapture={handlers.onLostPointerCapture}
      onKeyDown={handlers.onKeyDown}
    />
  );
};
