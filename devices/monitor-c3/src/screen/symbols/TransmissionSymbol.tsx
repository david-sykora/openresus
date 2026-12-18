import type { Ecg12SendPhase } from "../../ecg12/index.js";
import type { SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/** Props of {@link TransmissionSymbol}. */
export interface TransmissionSymbolProps extends SymbolProps {
  /** The phase of the transmission that the symbol shows: `connecting`, `sending` or `succeeded`. */
  readonly phase: Exclude<Ecg12SendPhase, "idle">;
}

/** Side of the symbol box in px (C3-TX-008). */
export const TRANSMISSION_SYMBOL_SIZE = 20;

const CENTRE = TRANSMISSION_SYMBOL_SIZE / 2;

/** Strength of the dimmed look (OQ-854). */
const DIMMED_OPACITY = 0.5;

/**
 * The symbol of a 12-lead ECG transmission (C3-TX-008): a circle with a short ECG trace. `connecting`
 * draws it in the dimmed colour; `sending` solid with a small arrow mark at its lower right;
 * `succeeded` solid with a tick at its lower right. The box is 20 x 20 px.
 */
export const TransmissionSymbol: Component<TransmissionSymbolProps> = (props) => {
  /** The dimmed look of `connecting`: the colour of the line at half strength (C3-TX-008). */
  const opacity = (): number => (props.phase === "connecting" ? DIMMED_OPACITY : 1);
  const left = (): number => props.x;
  const top = (): number => props.y;
  return (
    <g
      data-symbol="ecg12-transmission"
      data-phase={props.phase}
      fill="none"
      stroke={props.colour}
      stroke-opacity={opacity()}
      stroke-width="1.5"
    >
      <circle cx={left() + CENTRE} cy={top() + CENTRE} r={CENTRE - 1.5} />
      <polyline
        points={`${String(left() + 4)},${String(top() + 10)} ${String(left() + 7)},${String(top() + 10)} ${String(left() + 9)},${String(top() + 5)} ${String(left() + 11)},${String(top() + 14)} ${String(left() + 13)},${String(top() + 10)} ${String(left() + 15)},${String(top() + 10)}`}
      />
      {props.phase === "sending" ? (
        <polyline
          data-mark="arrow"
          points={`${String(left() + 14)},${String(top() + 18)} ${String(left() + 17)},${String(top() + 15)} ${String(left() + 19)},${String(top() + 18)}`}
        />
      ) : null}
      {props.phase === "succeeded" ? (
        <polyline
          data-mark="tick"
          points={`${String(left() + 13)},${String(top() + 16)} ${String(left() + 15)},${String(top() + 18)} ${String(left() + 19)},${String(top() + 13)}`}
        />
      ) : null}
    </g>
  );
};
