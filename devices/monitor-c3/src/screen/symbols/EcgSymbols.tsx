import type { SymbolProps } from "./AlarmSymbols.js";
import type { Component } from "solid-js";

/**
 * The heart symbol: a filled heart in the colour of the beats, drawn in a 14 x 14 px box from
 * `x`, `y` (C3-ECG-007, C3-SPO-010).
 */
export const HeartSymbol: Component<SymbolProps> = (props) => (
  <path
    data-symbol="heart"
    fill={props.colour}
    d={`M${String(props.x + 7)},${String(props.y + 13.5)} C${String(props.x + 7)},${String(props.y + 13.5)} ${String(props.x + 0.5)},${String(props.y + 9)} ${String(props.x + 0.5)},${String(props.y + 4.5)} C${String(props.x + 0.5)},${String(props.y + 2)} ${String(props.x + 2.3)},${String(props.y + 0.5)} ${String(props.x + 4.2)},${String(props.y + 0.5)} C${String(props.x + 5.5)},${String(props.y + 0.5)} ${String(props.x + 6.5)},${String(props.y + 1.2)} ${String(props.x + 7)},${String(props.y + 2.3)} C${String(props.x + 7.5)},${String(props.y + 1.2)} ${String(props.x + 8.5)},${String(props.y + 0.5)} ${String(props.x + 9.8)},${String(props.y + 0.5)} C${String(props.x + 11.7)},${String(props.y + 0.5)} ${String(props.x + 13.5)},${String(props.y + 2)} ${String(props.x + 13.5)},${String(props.y + 4.5)} C${String(props.x + 13.5)},${String(props.y + 9)} ${String(props.x + 7)},${String(props.y + 13.5)} ${String(props.x + 7)},${String(props.y + 13.5)} Z`}
  />
);

/** The QRS marker: a filled triangle, apex up, 5 px wide and 5 px high (C3-ECG-008). */
export const QRS_MARKER_SIZE_PX = 5;

/** Props of {@link QrsMarkerSymbol}. */
export interface QrsMarkerProps extends SymbolProps {
  /** The x of the QRS the marker stands under: the centre of the base. */
  readonly centreX: number;
}

/** One QRS marker, centred on `centreX` with its base on the bottom row of the symbol box. */
export const QrsMarkerSymbol: Component<QrsMarkerProps> = (props) => {
  const half = QRS_MARKER_SIZE_PX / 2;
  return (
    <polygon
      data-testid="qrs-marker"
      fill={props.colour}
      points={[
        [props.centreX - half, props.y + QRS_MARKER_SIZE_PX],
        [props.centreX + half, props.y + QRS_MARKER_SIZE_PX],
        [props.centreX, props.y],
      ]
        .map(([x, y]) => `${String(x)},${String(y)}`)
        .join(" ")}
    />
  );
};
