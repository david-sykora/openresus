import { KNOB_ANGLES } from "../machine/index.js";
import { FRONT_THEME } from "../screen/theme.js";
import { MODE_KNOB } from "./geometry.js";

import type { ModePosition } from "../machine/index.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link KnobCap}. */
export interface KnobCapProps {
  /** The position of the mode knob. */
  readonly position: Accessor<ModePosition>;
}

/** The rotation of the bar and the dot about the centre of the knob by an angle in degrees. */
function rotation(angle: number): string {
  return `rotate(${String(angle)} ${String(MODE_KNOB.centre.x)} ${String(MODE_KNOB.centre.y)})`;
}

/**
 * The mode knob cap with its bar and dot at the angle of the position (D3-CTL-006, D3-CTL-067): `manual`
 * 270, `monitor` 315, `off` 0, `pacer` 45, `aed` 90 degrees, clockwise from 12 o'clock. It is drawn over
 * the art's cap, so the art's bar and dot at `Off` are covered, and the position shows in the same
 * frame as it changes, without animation. Its radius is that of the `modeKnob` element.
 */
export const KnobCap: Component<KnobCapProps> = (props) => (
  <g
    data-testid="mode-knob-cap"
    data-position={props.position()}
    data-angle={KNOB_ANGLES[props.position()]}
  >
    <circle
      cx={MODE_KNOB.cap.cx}
      cy={MODE_KNOB.cap.cy}
      r={MODE_KNOB.cap.radius}
      fill={FRONT_THEME.knobCap}
      stroke={FRONT_THEME.knobCapEdge}
      stroke-width={MODE_KNOB.capEdgeWidth}
      data-part="cap"
    />
    <rect
      x={MODE_KNOB.bar.x}
      y={MODE_KNOB.bar.y}
      width={MODE_KNOB.bar.width}
      height={MODE_KNOB.bar.height}
      rx={MODE_KNOB.bar.radius}
      fill={FRONT_THEME.knobBar}
      transform={rotation(KNOB_ANGLES[props.position()])}
      data-part="bar"
    />
    <circle
      cx={MODE_KNOB.dot.cx}
      cy={MODE_KNOB.dot.cy}
      r={MODE_KNOB.dot.radius}
      fill={FRONT_THEME.knobDot}
      transform={rotation(KNOB_ANGLES[props.position()])}
      data-part="dot"
    />
  </g>
);
