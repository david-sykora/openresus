import { ScreenText } from "./ScreenText.js";
import { baselineOf } from "./typography.js";

import type { Component } from "solid-js";

/**
 * The scale axis of the CO2 curve at the left of the trace area: a line at x 29 from y +30, below
 * the unit line, to the zero line at y +90, with a tick and a label at the middle of the scale
 * (y +46, the scale is 88 px high from y +2) and at zero (C3-CO2-005, C3-SCR-031;
 * OQ-539).
 */
export const CO2_AXIS = {
  x: 29,
  lineTopY: 30,
  scaleTopY: 2,
  zeroY: 90,
  tickLength: 3,
  labelRightX: 25,
  /** The zero label stands this far above its tick, one px more than the mid label so that it stays off the separator below the field (UI-34). */
  zeroLabelLift: 4,
} as const;

/** Props of {@link Co2Axis}. */
export interface Co2AxisProps {
  readonly top: number;
  readonly colour: string;
  readonly mid: string;
  readonly zero: string;
}

/** The scale axis of the CO2 curve: the line, the ticks and the labels at mid-scale and zero (C3-CO2-005). */
export const Co2Axis: Component<Co2AxisProps> = (props) => {
  const a = CO2_AXIS;
  const midY = (): number => props.top + (a.scaleTopY + a.zeroY) / 2;
  const zeroY = (): number => props.top + a.zeroY;
  return (
    <g data-testid="co2-axis" fill="none" stroke={props.colour} stroke-width="1">
      <line x1={a.x + 0.5} y1={props.top + a.lineTopY} x2={a.x + 0.5} y2={zeroY() + 0.5} />
      <line x1={a.x - a.tickLength} y1={midY() + 0.5} x2={a.x} y2={midY() + 0.5} />
      <line x1={a.x - a.tickLength} y1={zeroY() + 0.5} x2={a.x} y2={zeroY() + 0.5} />
      <ScreenText
        textClass="unit"
        anchor="end"
        x={a.labelRightX}
        y={baselineOf(midY() - 3, "unit")}
        fill={props.colour}
      >
        {props.mid}
      </ScreenText>
      <ScreenText
        textClass="unit"
        anchor="end"
        x={a.labelRightX}
        y={baselineOf(zeroY() - a.zeroLabelLift, "unit")}
        fill={props.colour}
      >
        {props.zero}
      </ScreenText>
    </g>
  );
};
