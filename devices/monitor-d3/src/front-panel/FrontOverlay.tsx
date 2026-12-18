import { deviceLayout } from "../layout.generated.js";
import styles from "./FrontOverlay.module.css";
import { ART_SIZE } from "./geometry.js";
import { KeyRow, ShockKey } from "./KeyLights.js";
import { KnobCap } from "./KnobCap.js";
import { AlarmLamp, StatusWindow } from "./StatusLights.js";

import type { Indicators, ModePosition } from "../machine/index.js";
import type { Accessor, Component, JSX } from "solid-js";

/** Props of {@link FrontOverlay}. */
export interface FrontOverlayProps {
  /** The indicators and key lights at the current instant. */
  readonly indicators: Accessor<Indicators>;
  /** The position of the mode knob. */
  readonly position: Accessor<ModePosition>;
}

/** The position and size of the overlay: the image rectangle of the layout, in stage px. */
function overlayStyle(): JSX.CSSProperties {
  const { x, y, width, height } = deviceLayout.image;
  return {
    left: `${String(x)}px`,
    top: `${String(y)}px`,
    width: `${String(width)}px`,
    height: `${String(height)}px`,
  };
}

/**
 * The lit parts of the front face over the art (D3-CTL-006): the mode knob cap and pointer, the
 * alarm lamp, the four indicators of the status window, the key-row symbols with the Alarm Pause
 * and Shock lights. It is drawn in art units over the image, takes no pointer input and looks the
 * same in both palettes (D3-CTL-007): it never reads the palette.
 */
export const FrontOverlay: Component<FrontOverlayProps> = (props) => (
  <svg
    class={styles["overlay"]}
    style={overlayStyle()}
    viewBox={`0 0 ${String(ART_SIZE.width)} ${String(ART_SIZE.height)}`}
    aria-hidden="true"
    data-testid="front-overlay"
  >
    <AlarmLamp indicators={props.indicators} />
    <StatusWindow indicators={props.indicators} />
    <KeyRow indicators={props.indicators} />
    <ShockKey indicators={props.indicators} />
    <KnobCap position={props.position} />
  </svg>
);
