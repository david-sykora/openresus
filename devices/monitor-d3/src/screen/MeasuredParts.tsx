import { Index, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  SECONDARY_DASH_CAP_CENTRE,
  SECONDARY_DASH_COUNT,
  SECONDARY_DASH_HEIGHT,
  SECONDARY_DASH_PITCH,
  SECONDARY_DASH_WIDTH,
  SECONDARY_LABEL_RIGHT_OFFSET,
  SECONDARY_VALUE_X_OFFSET,
} from "./block-layout.js";
import { PARAMETER_TOKENS } from "./block-model.js";
import { perfusionSegmentsOf } from "./perfusion-meter.js";
import { ScreenText } from "./ScreenText.js";
import { baselineOf } from "./typography.js";

import type { BlockView } from "./block-model.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

/** Props of the parts of a measuring block. */
export interface MeasuredPartProps {
  readonly view: BlockView;
  readonly colours: PaletteColours;
}

/**
 * The perfusion meter of `spo2Block` (D3-SPO-001, D3-SPO-011, D3-SCR-122): segments in the SpO2
 * colour from the bottom, as many as the perfusion index of the last pulse asks (all at 10 % and
 * above); none without a value. Unlit segments are not drawn (OQ-2485).
 */
export const PerfusionMeter: Component<MeasuredPartProps> = (props) => {
  const colour = (): string => props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).value];
  const segments = (): ReturnType<typeof perfusionSegmentsOf> =>
    perfusionSegmentsOf(props.view.box, props.view.barFill ?? 0);
  return (
    <Show when={props.view.barFill !== undefined}>
      <g data-testid="perfusion-bar">
        <Show when={segments().length > 0}>
          <g data-testid="perfusion-bar-fill">
            <Index each={segments()}>
              {(segment) => (
                <rect
                  x={segment().x}
                  y={segment().y}
                  width={segment().width}
                  height={segment().height}
                  fill={colour()}
                  data-testid="perfusion-segment"
                />
              )}
            </Index>
          </g>
        </Show>
      </g>
    </Show>
  );
};

/** Props of {@link SecondaryDashes}. */
interface SecondaryDashesProps {
  readonly left: number;
  /** The first row of the capitals of the label the dashes stand beside. */
  readonly capTop: number;
  readonly fill: string;
}

/** The three dashes of a secondary line without a value (D3-SCR-123): 11 x 4 px at a 15 px pitch, centred on the cap centre of the label. */
const SecondaryDashes: Component<SecondaryDashesProps> = (props) => (
  <Index each={Array.from({ length: SECONDARY_DASH_COUNT }, (_unused, index) => index)}>
    {(index) => (
      <rect
        x={props.left + index() * SECONDARY_DASH_PITCH}
        y={props.capTop + SECONDARY_DASH_CAP_CENTRE - SECONDARY_DASH_HEIGHT / 2}
        width={SECONDARY_DASH_WIDTH}
        height={SECONDARY_DASH_HEIGHT}
        fill={props.fill}
        data-testid="secondary-no-value-bar"
      />
    )}
  </Index>
);

/**
 * The `awRR` and `Fi` lines of `co2Block` (D3-CO2-001, D3-SCR-123, OQ-2423): the label right-aligned
 * at block left + 194 in the CO2 colour, the value in `valueS` left-aligned at block left + 199 on
 * the label's baseline, or three dashes in its place. A value of `0` is drawn (D3-CO2-007).
 */
export const SecondaryLines: Component<MeasuredPartProps> = (props) => {
  const colour = (): string => props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).value];
  return (
    <Index each={props.view.secondary}>
      {(line) => (
        <g data-testid={`secondary-${line().id}`}>
          <ScreenText
            typeClass="blockLabel"
            x={props.view.box.left + SECONDARY_LABEL_RIGHT_OFFSET}
            y={baselineOf(line().capTop, "blockLabel")}
            fill={colour()}
            anchor="end"
            testId="secondary-label"
          >
            {line().label}
          </ScreenText>
          <Show when={!(line().id === "awrr" ? props.view.hide.awrr : props.view.hide.fi)}>
            <Show
              when={line().value !== undefined}
              fallback={
                <SecondaryDashes
                  left={props.view.box.left + SECONDARY_VALUE_X_OFFSET}
                  capTop={line().capTop}
                  fill={colour()}
                />
              }
            >
              <ScreenText
                typeClass="valueS"
                x={props.view.box.left + SECONDARY_VALUE_X_OFFSET}
                y={baselineOf(line().capTop, "blockLabel")}
                fill={colour()}
                testId="secondary-value"
              >
                {line().value ?? ""}
              </ScreenText>
            </Show>
          </Show>
        </g>
      )}
    </Index>
  );
};
