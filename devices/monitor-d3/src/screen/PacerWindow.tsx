import { Show } from "solid-js";

import {
  PACER_LABEL_CAP_TOP,
  PACER_LABEL_FIT_PX,
  PACER_MODE_CAP_TOP,
  PACER_MODE_FIT_PX,
  PACER_MODE_TEXT_X,
  PACER_OUTPUT_LABEL_X,
  PACER_OUTPUT_UNIT_FIT_PX,
  PACER_OUTPUT_UNIT_X,
  PACER_OUTPUT_VALUE_FIT_PX,
  PACER_OUTPUT_VALUE_RIGHT,
  PACER_RATE_LABEL_X,
  PACER_RATE_UNIT_FIT_PX,
  PACER_RATE_UNIT_X,
  PACER_RATE_VALUE_FIT_PX,
  PACER_RATE_VALUE_RIGHT,
  PACER_STATUS_CAP_TOP,
  PACER_STATUS_CENTRE_X,
  PACER_STATUS_FIT_PX,
  PACER_UNIT_CAP_TOP,
  PACER_VALUE_CAP_TOP,
} from "./window-layout.js";
import { WindowText } from "./Windows.js";

import type { PacerWindowView } from "./pacer-window-model.js";
import type { PaletteColours } from "./palette.js";
import type { WindowView } from "./screen-views.js";
import type { Accessor, Component } from "solid-js";

/** Props of {@link PacerWindow}. */
export interface PacerWindowProps {
  readonly view: PacerWindowView;
  readonly colours: PaletteColours;
}

/** The pacer mode and the status line (D3-PAC-009, D3-PAC-010 to D3-PAC-015). */
const PacerModeAndStatus: Component<PacerWindowProps> = (props) => (
  <>
    <WindowText
      look="pacerLabel"
      x={PACER_MODE_TEXT_X}
      capTop={PACER_MODE_CAP_TOP}
      fitWidth={PACER_MODE_FIT_PX}
      colours={props.colours}
    >
      {props.view.mode}
    </WindowText>
    <Show when={props.view.status}>
      {(status) => (
        <WindowText
          look="pacerStatus"
          x={PACER_STATUS_CENTRE_X}
          capTop={PACER_STATUS_CAP_TOP}
          anchor="middle"
          fitWidth={PACER_STATUS_FIT_PX}
          colours={props.colours}
        >
          {status()}
        </WindowText>
      )}
    </Show>
  </>
);

/** The label, the digits and the unit of the rate (D3-PAC-009, D3-PAC-021). */
const PacerRate: Component<PacerWindowProps> = (props) => (
  <>
    <WindowText
      look="pacerLabel"
      x={PACER_RATE_LABEL_X}
      capTop={PACER_LABEL_CAP_TOP}
      fitWidth={PACER_LABEL_FIT_PX}
      colours={props.colours}
    >
      {props.view.rateLabel}
    </WindowText>
    <WindowText
      look="pacerValue"
      x={PACER_RATE_VALUE_RIGHT}
      capTop={PACER_VALUE_CAP_TOP}
      anchor="end"
      fitWidth={PACER_RATE_VALUE_FIT_PX}
      colours={props.colours}
    >
      {props.view.rate}
    </WindowText>
    <WindowText
      look="pacerLabel"
      x={PACER_RATE_UNIT_X}
      capTop={PACER_UNIT_CAP_TOP}
      fitWidth={PACER_RATE_UNIT_FIT_PX}
      colours={props.colours}
    >
      {props.view.rateUnit}
    </WindowText>
  </>
);

/** The label, the digits and the unit of the output (D3-PAC-009, D3-PAC-022). */
const PacerOutput: Component<PacerWindowProps> = (props) => (
  <>
    <WindowText
      look="pacerLabel"
      x={PACER_OUTPUT_LABEL_X}
      capTop={PACER_LABEL_CAP_TOP}
      fitWidth={PACER_LABEL_FIT_PX}
      colours={props.colours}
    >
      {props.view.outputLabel}
    </WindowText>
    <WindowText
      look="pacerValue"
      x={PACER_OUTPUT_VALUE_RIGHT}
      capTop={PACER_VALUE_CAP_TOP}
      anchor="end"
      fitWidth={PACER_OUTPUT_VALUE_FIT_PX}
      colours={props.colours}
    >
      {props.view.output}
    </WindowText>
    <WindowText
      look="pacerLabel"
      x={PACER_OUTPUT_UNIT_X}
      capTop={PACER_UNIT_CAP_TOP}
      fitWidth={PACER_OUTPUT_UNIT_FIT_PX}
      colours={props.colours}
    >
      {props.view.outputUnit}
    </WindowText>
  </>
);

/**
 * The contents of the pacer window (09 "Panels", D3-PAC-009, D3-PAC-016): the pacer mode and the
 * labels and units in `therapyLabel`, the status in `therapyText`, the rate and output digits in
 * `energy`. It draws a view built from the machine (UI-41); every position is a constant of
 * `window-layout.ts`.
 */
export const PacerWindow: Component<PacerWindowProps> = (props) => (
  <g data-testid="pacer-contents">
    <PacerModeAndStatus {...props} />
    <PacerRate {...props} />
    <PacerOutput {...props} />
  </g>
);

/** Props of {@link PacerWindowSlot}. */
export interface PacerWindowSlotProps {
  readonly pacer: Accessor<PacerWindowView | undefined>;
  /** The pacer window of the layout. */
  readonly window: Accessor<WindowView | undefined>;
  readonly colours: PaletteColours;
}

/** The pacer window contents in the window of the layout, when both exist. */
export const PacerWindowSlot: Component<PacerWindowSlotProps> = (props) => (
  <Show when={props.window() === undefined ? undefined : props.pacer()}>
    {(view) => <PacerWindow view={view()} colours={props.colours} />}
  </Show>
);
