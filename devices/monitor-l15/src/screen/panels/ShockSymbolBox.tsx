import { THERAPY_COLOURS } from "../theme.js";
import { SHOCK_BOX, SYMBOL_BOLT } from "../therapy-layout.js";

import type { Component } from "solid-js";

/** Props of {@link ShockSymbolBox}. */
export interface ShockSymbolBoxProps {
  /** The down triangle is shown at this instant (it flashes, L15-MAN-014). */
  readonly triangleOn: boolean;
}

/**
 * The shock symbol box of the charged panel (L15-SCR-128): a white box across most of
 * the body width with the dark down triangle above the red round shock symbol and its
 * white bolt.
 */
export const ShockSymbolBox: Component<ShockSymbolBoxProps> = (props) => {
  const centreX = SHOCK_BOX.x + SHOCK_BOX.width / 2;
  const { triangle, symbol } = SHOCK_BOX;
  const triangleTop = SHOCK_BOX.top + triangle.top;
  const triangleLeft = centreX - triangle.width / 2;
  const symbolY = SHOCK_BOX.top + symbol.centreY;
  return (
    <g data-testid="shock-symbol-box">
      <rect
        x={SHOCK_BOX.x}
        y={SHOCK_BOX.top}
        width={SHOCK_BOX.width}
        height={SHOCK_BOX.height}
        fill={THERAPY_COLOURS.boxFill}
      />
      <polygon
        data-testid="shock-triangle"
        data-on={props.triangleOn ? "true" : "false"}
        points={`${String(triangleLeft)},${String(triangleTop)} ${String(triangleLeft + triangle.width)},${String(triangleTop)} ${String(centreX)},${String(triangleTop + triangle.height)}`}
        fill={THERAPY_COLOURS.triangle}
        opacity={props.triangleOn ? 1 : 0}
      />
      <circle
        data-testid="shock-symbol"
        cx={centreX}
        cy={symbolY}
        r={symbol.radius}
        fill={THERAPY_COLOURS.shockRed}
      />
      <polygon
        transform={`translate(${String(centreX - SYMBOL_BOLT.width / 2)} ${String(symbolY - SYMBOL_BOLT.height / 2)})`}
        points={SYMBOL_BOLT.points}
        fill={THERAPY_COLOURS.shockBolt}
      />
    </g>
  );
};
