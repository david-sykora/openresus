import { BUTTON_HEIGHT_PX, SHEET_COLOURS } from "./sheet-theme.js";
import styles from "./TwelveLeadSheet.module.css";

import type { Component } from "solid-js";

/** The strokes of the cross, in px of the square box of the button. */
const CROSS_FROM = 14;
const CROSS_TO = BUTTON_HEIGHT_PX - CROSS_FROM;
const CROSS_STROKE_PX = 3;
const CROSS_PATH = `M${String(CROSS_FROM)} ${String(CROSS_FROM)}L${String(CROSS_TO)} ${String(CROSS_TO)}M${String(CROSS_TO)} ${String(CROSS_FROM)}L${String(CROSS_FROM)} ${String(CROSS_TO)}`;

/** Props of {@link CloseButton}. */
export interface CloseButtonProps {
  /** The accessible name of the button. */
  readonly label: string;
  /** Called when the button is pressed. */
  readonly onClose: () => void;
  /** Receives the button element, so the sheet can give it the focus. */
  readonly buttonRef: (element: HTMLButtonElement) => void;
}

/** The close button at the top right of the sheet: a 44 px square with a cross drawn as SVG. */
export const CloseButton: Component<CloseButtonProps> = (props) => (
  <button
    type="button"
    class={styles["close"]}
    aria-label={props.label}
    ref={(element) => {
      props.buttonRef(element);
    }}
    onClick={() => {
      props.onClose();
    }}
  >
    <svg
      width={BUTTON_HEIGHT_PX}
      height={BUTTON_HEIGHT_PX}
      viewBox={`0 0 ${String(BUTTON_HEIGHT_PX)} ${String(BUTTON_HEIGHT_PX)}`}
      aria-hidden="true"
    >
      <path d={CROSS_PATH} stroke={SHEET_COLOURS.ink} stroke-width={CROSS_STROKE_PX} fill="none" />
    </svg>
  </button>
);
