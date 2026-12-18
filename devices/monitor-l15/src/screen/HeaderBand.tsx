import { Show } from "solid-js";

import {
  HEADER_BASELINE,
  HEADER_BAND_HEIGHT,
  HEADER_LABEL_X,
  HEADER_UNIT_RIGHT,
  VITAL_COLUMN_WIDTH,
} from "./layout.js";
import { ScreenText } from "./ScreenText.js";

import type { Component } from "solid-js";

/** Props of {@link HeaderBand}. */
export interface HeaderBandProps {
  /** Top of the band in screen px. */
  readonly top: number;
  readonly label: string;
  /** Unit text right aligned at x 117; `undefined` for none. */
  readonly unit: string | undefined;
  readonly fill: string;
  /** Colour of the band; `undefined` when the band is already drawn (the HR header is the status bar). */
  readonly band: string | undefined;
}

/** The header band of a vital area (L15-SCR-080): label at x 6, unit right aligned at x 117. */
export const HeaderBand: Component<HeaderBandProps> = (props) => (
  <g data-testid="header-band">
    <Show when={props.band}>
      {(band) => (
        <rect
          x={0}
          y={props.top}
          width={VITAL_COLUMN_WIDTH}
          height={HEADER_BAND_HEIGHT}
          fill={band()}
        />
      )}
    </Show>
    <ScreenText
      textClass="header"
      x={HEADER_LABEL_X}
      y={props.top + HEADER_BASELINE}
      fill={props.fill}
    >
      {props.label}
    </ScreenText>
    <Show when={props.unit}>
      {(unit) => (
        <ScreenText
          textClass="header"
          x={HEADER_UNIT_RIGHT}
          y={props.top + HEADER_BASELINE}
          anchor="end"
          fill={props.fill}
        >
          {unit()}
        </ScreenText>
      )}
    </Show>
  </g>
);
