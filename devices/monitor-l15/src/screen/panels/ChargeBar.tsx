import { THERAPY_COLOURS } from "../theme.js";
import { CHARGE_BAR } from "../therapy-layout.js";

import type { Component } from "solid-js";

/** Props of {@link ChargeBar}. */
export interface ChargeBarProps {
  /** The share of the bar that is filled, 0 to 1. */
  readonly fraction: number;
}

/**
 * The charge bar of a therapy panel (L15-SCR-128, OQ-165): a 2 px frame, the dark
 * track and the fill from the left with a light 2 px top line. The frame is part of
 * the 26 px height.
 */
export const ChargeBar: Component<ChargeBarProps> = (props) => {
  const innerWidth = CHARGE_BAR.width - 2 * CHARGE_BAR.frame;
  const innerHeight = CHARGE_BAR.height - 2 * CHARGE_BAR.frame;
  const fillWidth = (): number => Math.floor(innerWidth * Math.min(Math.max(props.fraction, 0), 1));
  return (
    <g data-testid="charge-bar">
      <rect
        x={CHARGE_BAR.x}
        y={CHARGE_BAR.top}
        width={CHARGE_BAR.width}
        height={CHARGE_BAR.height}
        fill={THERAPY_COLOURS.chargeFrame}
      />
      <rect
        x={CHARGE_BAR.x + CHARGE_BAR.frame}
        y={CHARGE_BAR.top + CHARGE_BAR.frame}
        width={innerWidth}
        height={innerHeight}
        fill={THERAPY_COLOURS.chargeTrack}
      />
      <rect
        x={CHARGE_BAR.x + CHARGE_BAR.frame}
        y={CHARGE_BAR.top + CHARGE_BAR.frame}
        width={fillWidth()}
        height={innerHeight}
        fill={THERAPY_COLOURS.chargeFill}
        data-testid="charge-fill"
      />
      <rect
        x={CHARGE_BAR.x + CHARGE_BAR.frame}
        y={CHARGE_BAR.top + CHARGE_BAR.frame}
        width={fillWidth()}
        height={CHARGE_BAR.topLine}
        fill={THERAPY_COLOURS.chargeTop}
      />
    </g>
  );
};
