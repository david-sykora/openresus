import type { Component } from "solid-js";

/** Props of the symbols drawn at a position in screen px with one colour. */
export interface SymbolProps {
  /** Left edge of the symbol box. */
  readonly x: number;
  /** Top edge of the symbol box. */
  readonly y: number;
  readonly colour: string;
}

/** Props of the symbols that scale with a side length. */
export interface SizedSymbolProps extends SymbolProps {
  /** Side of the square box in px. */
  readonly size: number;
}

/**
 * The clock symbol: a circle with one hand (C3-SCR-009, NIBP interval mode C3-ALM-004).
 * The box is `size` x `size` px.
 */
export const ClockSymbol: Component<SizedSymbolProps> = (props) => (
  <g data-symbol="clock" fill="none" stroke={props.colour} stroke-width="1">
    <circle cx={props.x + props.size / 2} cy={props.y + props.size / 2} r={(props.size - 1) / 2} />
    <line
      x1={props.x + props.size / 2}
      y1={props.y + props.size / 2}
      x2={props.x + props.size / 2}
      y2={props.y + 2}
    />
  </g>
);

/**
 * The hourglass symbol: two triangles tip to tip between two bars (deployment time C3-SCR-009,
 * oximeter calibrating C3-ALM-004, splash and shutdown image). The box is `size` x `size` px.
 */
export const HourglassSymbol: Component<SizedSymbolProps> = (props) => {
  const left = (): number => props.x + 1;
  const right = (): number => props.x + props.size - 1;
  const middle = (): number => props.x + props.size / 2;
  const bottom = (): number => props.y + props.size - 0.5;
  const centre = (): number => props.y + props.size / 2;
  return (
    <g data-symbol="hourglass" fill="none" stroke={props.colour} stroke-width="1">
      <line x1={props.x} y1={props.y + 0.5} x2={props.x + props.size} y2={props.y + 0.5} />
      <line x1={props.x} y1={bottom()} x2={props.x + props.size} y2={bottom()} />
      <polygon
        points={`${String(left())},${String(props.y + 1)} ${String(right())},${String(props.y + 1)} ${String(middle())},${String(centre())}`}
      />
      <polygon
        points={`${String(middle())},${String(centre())} ${String(left())},${String(bottom())} ${String(right())},${String(bottom())}`}
      />
    </g>
  );
};

/** The outline of the bell of the crossed-out symbol (13 x 11 px box). */
function bellOffPath(x: number, y: number): string {
  return `M${String(x + 3)},${String(y + 8)} V${String(y + 5)} A3.5,3.5 0 0 1 ${String(x + 10)},${String(y + 5)} V${String(y + 8)} L${String(x + 11.5)},${String(y + 9.5)} H${String(x + 1.5)} Z`;
}

/**
 * The "physiological alarm disabled" symbol: a bell crossed out (C3-ALM-002). The box is 13 x 11
 * px; the legs of the crossing reach 2 px below it (C3-SCR-021).
 */
export const BellOffSymbol: Component<SymbolProps> = (props) => (
  <g data-symbol="bell-off" fill="none" stroke={props.colour} stroke-width="1">
    <path d={bellOffPath(props.x, props.y)} />
    <line x1={props.x + 6.5} y1={props.y} x2={props.x + 6.5} y2={props.y + 1.5} />
    <line x1={props.x + 5} y1={props.y + 10.5} x2={props.x + 8} y2={props.y + 10.5} />
    <line x1={props.x} y1={props.y + 12} x2={props.x + 13} y2={props.y - 1} />
  </g>
);

/** The outline of the bell of the technical-text symbol (14 x 14 px box). */
function bellPath(x: number, y: number): string {
  return `M${String(x + 3)},${String(y + 10)} V${String(y + 6)} A4,4 0 0 1 ${String(x + 11)},${String(y + 6)} V${String(y + 10)} L${String(x + 13)},${String(y + 12)} H${String(x + 1)} Z`;
}

/** The alarm symbol of a technical text: a bell outline of 14 x 14 px (C3-ALM-005). */
export const BellSymbol: Component<SymbolProps> = (props) => (
  <g data-symbol="bell" fill="none" stroke={props.colour} stroke-width="1">
    <path d={bellPath(props.x, props.y)} />
    <line x1={props.x + 7} y1={props.y + 1} x2={props.x + 7} y2={props.y + 2.5} />
    <line x1={props.x + 5.5} y1={props.y + 13.5} x2={props.x + 8.5} y2={props.y + 13.5} />
  </g>
);

/** What the alarm slot of a parameter field shows (C3-ALM-002, C3-ALM-004). */
export type AlarmSymbolKind = "bellOff" | "hourglass" | "clock";

/** The side of the hourglass and the clock inside the 13 x 11 px alarm slot. */
export const ALARM_SLOT_SIDE_PX = 11;
