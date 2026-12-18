import { formatClock } from "../therapy/clock-text.js";
import { ScreenText } from "./ScreenText.js";
import { CounterSymbol } from "./symbols/CounterSymbols.js";
import {
  COUNTER_RIGHT_X,
  COUNTER_ROW_TOPS,
  COUNTER_SYMBOL_GAP,
  COUNTER_SYMBOL_SIDE,
} from "./therapy-layout.js";
import { baselineOf } from "./typography.js";

import type { CounterSymbolKind } from "./symbols/CounterSymbols.js";
import type { Component } from "solid-js";

/** Props of {@link Counter}. */
interface CounterProps {
  readonly row: 0 | 1 | 2;
  readonly text: string;
  readonly symbol: CounterSymbolKind;
  readonly colour: string;
}

/** One row of the counter column: the digits right-aligned before the symbol, which ends at x 627 (C3-AED-018, C3-MAN-013). */
const Counter: Component<CounterProps> = (props) => {
  const top = (): number => COUNTER_ROW_TOPS[props.row];
  return (
    <g data-testid="counter" data-row={props.row}>
      <ScreenText
        textClass="panelCounter"
        anchor="end"
        x={COUNTER_RIGHT_X - COUNTER_SYMBOL_SIDE - COUNTER_SYMBOL_GAP}
        y={baselineOf(top(), "panelCounter")}
        fill={props.colour}
      >
        {props.text}
      </ScreenText>
      <CounterSymbol
        kind={props.symbol}
        x={COUNTER_RIGHT_X - COUNTER_SYMBOL_SIDE}
        y={top()}
        side={COUNTER_SYMBOL_SIDE}
        colour={props.colour}
      />
    </g>
  );
};

/** Props of {@link PanelCounters}. */
export interface PanelCountersProps {
  readonly modeClockS: number;
  readonly shockCount: number;
  readonly cprS: number;
  readonly colour: string;
}

/**
 * The counter column: the mode clock `mm:ss` with the hourglass, the shock counter `n` with the
 * bolt and the CPR timer `mm:ss` with the small pie (C3-AED-018, C3-MAN-013, C3-MAN-045,
 * C3-MAN-046, C3-MAN-049).
 */
export const PanelCounters: Component<PanelCountersProps> = (props) => (
  <g data-testid="counters">
    <Counter row={0} text={formatClock(props.modeClockS)} symbol="clock" colour={props.colour} />
    <Counter row={1} text={String(props.shockCount)} symbol="shock" colour={props.colour} />
    <Counter row={2} text={formatClock(props.cprS)} symbol="cpr" colour={props.colour} />
  </g>
);
