import { For, Show } from "solid-js";

import { ScreenText } from "./ScreenText.js";
import { baselineOf } from "./typography.js";
import {
  CALIBRATION_BAR_LEFT,
  CALIBRATION_BAR_WIDTH,
  CALIBRATION_LABEL_X,
  CO2_DOT_OFF_PX,
  CO2_DOT_ON_PX,
  CO2_NUMBER_ABOVE_ZERO_LINE,
  CO2_NUMBER_BELOW_TOP_LINE,
  CO2_SCALE_NUMBER_X,
  CO2_SCALE_TOP_LINE_LEFT,
  FILTER_SLOT,
  GAIN_SLOT,
  LEAD_SLOT,
  NAME_X,
  NOTCH_X,
  TRACE_BAND_LEFT,
  TRACE_BAND_RIGHT,
} from "./wave-layout.js";

import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { Co2Scale, RowView } from "./wave-rows.js";
import type { Component } from "solid-js";

/** The x of the centre of a label slot x a..b: the middle of its pixels. */
export function slotCentreOf(slot: Box): number {
  return (slot.left + slot.right + 1) / 2;
}

/** Props of {@link EcgRowLabels}. */
interface RowProps {
  readonly row: RowView;
  readonly colours: PaletteColours;
}

/**
 * The label line of an ECG row (D3-SCR-031, D3-ECG-020): the lead centred in x 2..73, the gain centred
 * in x 85..144, the filter centred in x 180..259 and the notch text left at x 305, in `ecg` and
 * `waveLabel`; an ECG2 row has the lead and the gain only.
 */
const EcgRowLabels: Component<RowProps> = (props) => {
  const y = (): number => baselineOf(props.row.labelCapTop, "waveLabel");
  return (
    <Show when={props.row.ecg}>
      {(labels) => (
        <>
          <ScreenText
            typeClass="waveLabel"
            x={slotCentreOf(LEAD_SLOT)}
            y={y()}
            fill={props.colours.ecg}
            anchor="middle"
            testId="lead-label"
          >
            {labels().lead}
          </ScreenText>
          <ScreenText
            typeClass="waveLabel"
            x={slotCentreOf(GAIN_SLOT)}
            y={y()}
            fill={props.colours.ecg}
            anchor="middle"
            testId="gain-label"
          >
            {labels().gain}
          </ScreenText>
          <Show when={labels().filter}>
            {(filter) => (
              <ScreenText
                typeClass="waveLabel"
                x={slotCentreOf(FILTER_SLOT)}
                y={y()}
                fill={props.colours.ecg}
                anchor="middle"
                testId="filter-label"
              >
                {filter()}
              </ScreenText>
            )}
          </Show>
          <Show when={labels().notch}>
            {(notch) => (
              <ScreenText
                typeClass="waveLabel"
                x={NOTCH_X}
                y={y()}
                fill={props.colours.ecg}
                testId="notch-label"
              >
                {notch()}
              </ScreenText>
            )}
          </Show>
        </>
      )}
    </Show>
  );
};

/**
 * The calibration bar of an ECG row (D3-SCR-032): 2 px wide at x 79..80, centred on the baseline, as
 * high as the shown voltage at the row's gain, with its label left at x 83 and its baseline at the
 * bar's foot, in `ecgDim` and `waveLabel`.
 */
const CalibrationBar: Component<RowProps> = (props) => (
  <Show when={props.row.calibration}>
    {(calibration) => (
      <>
        <rect
          x={CALIBRATION_BAR_LEFT}
          y={props.row.restLineY - calibration().heightPx / 2}
          width={CALIBRATION_BAR_WIDTH}
          height={calibration().heightPx}
          fill={props.colours.ecgDim}
          data-testid="calibration-bar"
        />
        <ScreenText
          typeClass="waveLabel"
          x={CALIBRATION_LABEL_X}
          y={props.row.restLineY + calibration().heightPx / 2}
          fill={props.colours.ecgDim}
          testId="calibration-label"
        >
          {calibration().text}
        </ScreenText>
      </>
    )}
  </Show>
);

/** The name of a pleth or CO2 row, left at x 8 in the colour of its waveform (D3-SCR-031). */
const RowName: Component<RowProps> = (props) => (
  <Show when={props.row.name}>
    {(name) => (
      <ScreenText
        typeClass="waveLabel"
        x={NAME_X}
        y={baselineOf(props.row.labelCapTop, "waveLabel")}
        fill={props.row.kind === "co2" ? props.colours.co2 : props.colours.spo2}
        testId="row-name"
      >
        {name()}
      </ScreenText>
    )}
  </Show>
);

/** Props of {@link ScaleLine}. */
interface ScaleLineProps {
  readonly y: number;
  /** The x at which the dotted line starts; it ends at the right edge of the trace band. */
  readonly left: number;
  /** The baseline of the number. */
  readonly numberY: number;
  readonly text: string;
  readonly colours: PaletteColours;
  readonly testId: string;
}

/** One dotted scale line across the trace band: 1 px high, 2 px on and 2 px off, with its number left at x 44 (D3-SCR-034). */
const ScaleLine: Component<ScaleLineProps> = (props) => (
  <>
    <line
      x1={props.left}
      x2={TRACE_BAND_RIGHT + 1}
      y1={props.y + 0.5}
      y2={props.y + 0.5}
      stroke={props.colours.co2Dim}
      stroke-width="1"
      stroke-dasharray={`${String(CO2_DOT_ON_PX)} ${String(CO2_DOT_OFF_PX)}`}
      data-testid={`${props.testId}-line`}
    />
    <ScreenText
      typeClass="waveLabel"
      x={CO2_SCALE_NUMBER_X}
      y={props.numberY}
      fill={props.colours.co2Dim}
      testId={`${props.testId}-number`}
    >
      {props.text}
    </ScreenText>
  </>
);

/** Props of {@link Co2ScaleLines}. */
interface Co2ScaleLinesProps {
  readonly scale: Co2Scale;
  readonly colours: PaletteColours;
}

/**
 * The two scale lines and numbers of a CO2 row (D3-SCR-034): the number of the scale top hangs under
 * its line (cap top 3 px below it), the `0` stands on its line (baseline 2 px above it).
 */
const Co2ScaleLines: Component<Co2ScaleLinesProps> = (props) => (
  <>
    <ScaleLine
      y={props.scale.topLineY}
      left={CO2_SCALE_TOP_LINE_LEFT}
      numberY={baselineOf(props.scale.topLineY + CO2_NUMBER_BELOW_TOP_LINE, "waveLabel")}
      text={props.scale.topText}
      colours={props.colours}
      testId="co2-scale-top"
    />
    <ScaleLine
      y={props.scale.zeroLineY}
      left={TRACE_BAND_LEFT}
      numberY={props.scale.zeroLineY - CO2_NUMBER_ABOVE_ZERO_LINE}
      text={props.scale.zeroText}
      colours={props.colours}
      testId="co2-scale-zero"
    />
  </>
);

/** Props of {@link WaveformLabels}. */
export interface WaveformLabelsProps {
  readonly rows: readonly RowView[];
  readonly colours: PaletteColours;
}

/**
 * The vector parts of the waveform rows (D3-SCR-030 to D3-SCR-034): each row's label line, the
 * calibration bar of an ECG row, the name of a pleth or CO2 row and the scale lines of a CO2 row.
 * A row that the settings leave empty draws nothing, not even a label (D3-SCR-014).
 */
export const WaveformLabels: Component<WaveformLabelsProps> = (props) => (
  <For each={props.rows}>
    {(row) => (
      <Show when={row.kind !== "empty"}>
        <g data-testid={`row-${row.id}`} data-kind={row.kind}>
          <EcgRowLabels row={row} colours={props.colours} />
          <CalibrationBar row={row} colours={props.colours} />
          <RowName row={row} colours={props.colours} />
          <Show when={row.co2}>
            {(scale) => <Co2ScaleLines scale={scale()} colours={props.colours} />}
          </Show>
        </g>
      </Show>
    )}
  </For>
);
