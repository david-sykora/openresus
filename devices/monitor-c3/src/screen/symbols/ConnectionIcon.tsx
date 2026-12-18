import type { SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/** The connection icon: 84 x 20 px at x 545..628, y 2..21 (C3-SCR-014). */
export const CONNECTION_ICON = { x: 545, y: 2, width: 84, height: 20 } as const;

/** Props of a symbol that has a part cut out in the colour of the surface it stands on. */
export interface CutoutSymbolProps extends SymbolProps {
  readonly cutout: string;
}

/** Props of {@link ConnectionIcon}. */
export interface ConnectionIconProps {
  readonly colour: string;
  /** The fill of the status/alarm line, which the bolt is cut out in. */
  readonly cutout: string;
}

/** The width of one module symbol and of one joining bar inside the icon. */
const SYMBOL_WIDTH = 22;
const BAR_WIDTH = 9;

/** The patient module: head and shoulders. */
const PatientModule: Component<SymbolProps> = (props) => (
  <g data-symbol="patient-module" fill={props.colour}>
    <circle cx={props.x + 11} cy={props.y + 5.5} r="4.5" />
    <path
      d={`M${String(props.x + 3)},${String(props.y + 20)} Q${String(props.x + 3)},${String(props.y + 11)} ${String(props.x + 11)},${String(props.y + 11)} Q${String(props.x + 19)},${String(props.y + 11)} ${String(props.x + 19)},${String(props.y + 20)} Z`}
    />
  </g>
);

/** The display module: an eye. */
const DisplayModule: Component<SymbolProps> = (props) => (
  <g data-symbol="display-module" fill="none" stroke={props.colour} stroke-width="1.5">
    <ellipse cx={props.x + 11} cy={props.y + 10} rx="10" ry="6.5" />
    <circle cx={props.x + 11} cy={props.y + 10} r="3" fill={props.colour} />
  </g>
);

/** The therapy module: a heart with a bolt. */
const DefibrillatorModule: Component<CutoutSymbolProps> = (props) => (
  <g data-symbol="defibrillator" fill={props.colour}>
    <path
      d={`M${String(props.x + 11)},${String(props.y + 19)} L${String(props.x + 2)},${String(props.y + 10)} A5,5 0 0 1 ${String(props.x + 11)},${String(props.y + 5)} A5,5 0 0 1 ${String(props.x + 20)},${String(props.y + 10)} Z`}
    />
    <polygon
      fill={props.cutout}
      points={`${String(props.x + 12)},${String(props.y + 6)} ${String(props.x + 8)},${String(props.y + 12)} ${String(props.x + 11)},${String(props.y + 12)} ${String(props.x + 10)},${String(props.y + 17)} ${String(props.x + 15)},${String(props.y + 10)} ${String(props.x + 12)},${String(props.y + 10)}`}
    />
  </g>
);

/**
 * The connection icon (C3-SCR-014): the symbols of the patient module, the display module and the
 * therapy module joined by two thick solid bars. It is static: no other connection
 * state is ever drawn.
 */
export const ConnectionIcon: Component<ConnectionIconProps> = (props) => {
  const { x, y } = CONNECTION_ICON;
  const barY = y + 8;
  return (
    <g data-testid="connection-icon" aria-hidden="true">
      <PatientModule x={x} y={y} colour={props.colour} />
      <rect x={x + SYMBOL_WIDTH} y={barY} width={BAR_WIDTH} height="4" fill={props.colour} />
      <DisplayModule x={x + SYMBOL_WIDTH + BAR_WIDTH} y={y} colour={props.colour} />
      <rect
        x={x + 2 * SYMBOL_WIDTH + BAR_WIDTH}
        y={barY}
        width={BAR_WIDTH}
        height="4"
        fill={props.colour}
      />
      <DefibrillatorModule
        x={x + 2 * (SYMBOL_WIDTH + BAR_WIDTH)}
        y={y}
        colour={props.colour}
        cutout={props.cutout}
      />
    </g>
  );
};
