import { For, Match, Show, Switch } from "solid-js";

import {
  BRACKET,
  BRACKET_NUMBER_CAP_TOP,
  BRACKET_TICK,
  CAL_BAR,
  CAL_TEXT_ABOVE_BASELINE_PX,
  CAL_TEXT_GAP_PX,
  FIELD_LABEL,
  FIELD_SUB,
  SCALE_LABEL,
} from "./field-layout.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type {
  BracketMarker,
  CalibrationMarker,
  FieldView,
  ScaleMarker,
} from "./waveform-fields.js";
import type { Component } from "solid-js";

/** Props of the markers: the field they belong to. */
interface MarkerProps<TMarker> {
  readonly field: FieldView;
  readonly marker: TMarker;
}

/**
 * The ECG size marker (B8-SCR-029): a bar 10 px wide at +110..+119, 1 mV high at the current size
 * and centred on the baseline of the trace, in `calBar`, with the text `1 mV` standing on the
 * baseline of the trace (its baseline 1 px above it), left ink edge at +127. The bar is cut at the
 * edges of the field like the trace.
 */
const Calibration: Component<MarkerProps<CalibrationMarker>> = (props) => {
  const top = (): number => Math.round(props.field.baselineY - props.marker.heightPx / 2);
  return (
    <g data-testid="calibration-bar" data-height={props.marker.heightPx}>
      <rect
        x={CAL_BAR.x}
        y={top()}
        width={CAL_BAR.width}
        height={props.marker.heightPx}
        fill={SCREEN_THEME.calBar}
      />
      <ScreenText
        typeClass="waveSub"
        x={CAL_BAR.x + CAL_BAR.width + CAL_TEXT_GAP_PX}
        y={props.field.baselineY - CAL_TEXT_ABOVE_BASELINE_PX}
        fill={SCREEN_THEME.calBar}
        testId="calibration-text"
      >
        {props.marker.text}
      </ScreenText>
    </g>
  );
};

/**
 * The pleth scale marker (B8-SCR-030): a bracket 3 px wide at +90..+92 over the scale height with
 * three ticks pointing right, in `waveLabel`, and the size number with its capitals at +5 in
 * `waveSub`. The bracket stands on the baseline of the trace and rises by the scale height, not
 * above +18 (OQ-1426).
 */
const Bracket: Component<MarkerProps<BracketMarker>> = (props) => {
  const top = (): number => props.field.baselineY - props.marker.heightPx;
  const ticks = (): readonly number[] => [
    top(),
    Math.round(top() + props.marker.heightPx / 2 - BRACKET_TICK.height / 2),
    props.field.baselineY - BRACKET_TICK.height,
  ];
  return (
    <g data-testid="pleth-bracket" data-height={props.marker.heightPx}>
      <rect
        x={BRACKET.x}
        y={top()}
        width={BRACKET.width}
        height={props.marker.heightPx}
        fill={SCREEN_THEME.waveLabel}
      />
      <For each={ticks()}>
        {(y) => (
          <rect
            x={BRACKET.x + BRACKET.width}
            y={y}
            width={BRACKET_TICK.length}
            height={BRACKET_TICK.height}
            fill={SCREEN_THEME.waveLabel}
          />
        )}
      </For>
      <ScreenText
        typeClass="waveSub"
        x={BRACKET.x}
        y={baselineOf(BRACKET_NUMBER_CAP_TOP, "waveSub")}
        fill={SCREEN_THEME.waveLabel}
        testId="pleth-scale-number"
      >
        {props.marker.number}
      </ScreenText>
    </g>
  );
};

/**
 * The CO2 scale (B8-CO2-005): the top value of the scale at the top of the row and `0` at the zero
 * line, in `waveLabel` (B8-SCR-030, OQ-1440).
 */
const Scale: Component<MarkerProps<ScaleMarker>> = (props) => (
  <g data-testid="co2-scale">
    <ScreenText
      typeClass="waveSub"
      x={SCALE_LABEL.x}
      y={baselineOf(SCALE_LABEL.topCapTop, "waveSub")}
      fill={SCREEN_THEME.waveLabel}
      testId="co2-scale-top"
    >
      {props.marker.top}
    </ScreenText>
    <ScreenText
      typeClass="waveSub"
      x={SCALE_LABEL.x}
      y={props.field.baselineY - SCALE_LABEL.zeroGapPx}
      fill={SCREEN_THEME.waveLabel}
      testId="co2-scale-zero"
    >
      {props.marker.bottom}
    </ScreenText>
  </g>
);

/** Props of {@link FieldTexts}. */
interface FieldProps {
  readonly field: FieldView;
}

/** The texts of a field: the label, the optional second line and the optional message (B8-SCR-028, B8-SCR-034). */
const FieldTexts: Component<FieldProps> = (props) => (
  <>
    <ScreenText
      typeClass="waveLabel"
      x={FIELD_LABEL.x}
      y={baselineOf(FIELD_LABEL.capTop, "waveLabel")}
      fill={SCREEN_THEME.waveLabel}
      testId="field-label"
    >
      {props.field.label}
    </ScreenText>
    <Show when={props.field.sub}>
      {(sub) => (
        <ScreenText
          typeClass="waveSub"
          x={FIELD_SUB.x}
          y={baselineOf(FIELD_SUB.capTop, "waveSub")}
          fill={SCREEN_THEME.waveLabel}
          testId="field-sub"
        >
          {sub()}
        </ScreenText>
      )}
    </Show>
    <Show when={props.field.message}>
      {(message) => (
        <ScreenText
          typeClass="infoText"
          anchor="middle"
          x={props.field.box.width / 2}
          y={baselineOf(
            Math.round((props.field.box.height - TYPE_CLASSES.infoText.capPx) / 2),
            "infoText",
          )}
          fill={SCREEN_THEME.waveLabel}
          testId="field-message"
        >
          {message()}
        </ScreenText>
      )}
    </Show>
  </>
);

/** Props of {@link WaveformLabels}. */
export interface WaveformLabelsProps {
  readonly fields: readonly FieldView[];
}

/**
 * The labels and markers of the waveform fields (B8-SCR-028 to B8-SCR-030): offsets from the
 * top-left pixel of each field, so they move with the left edge of the area (B8-SCR-033). They are
 * drawn under the canvases, so the trace passes over them (B8-SCR-031). A field has no outline and
 * takes no touch (B8-SCR-027, B8-SCR-036).
 */
export const WaveformLabels: Component<WaveformLabelsProps> = (props) => (
  <g data-testid="waveform-labels">
    <For each={props.fields}>
      {(field) => (
        <svg
          data-testid={`field-${field.id}`}
          data-empty={field.empty}
          x={field.box.left}
          y={field.box.top}
          width={field.box.width}
          height={field.box.height}
        >
          <Show when={!field.empty}>
            <FieldTexts field={field} />
            <Switch>
              <Match when={field.marker?.kind === "calibration" ? field.marker : undefined}>
                {(marker) => <Calibration field={field} marker={marker()} />}
              </Match>
              <Match when={field.marker?.kind === "bracket" ? field.marker : undefined}>
                {(marker) => <Bracket field={field} marker={marker()} />}
              </Match>
              <Match when={field.marker?.kind === "scale" ? field.marker : undefined}>
                {(marker) => <Scale field={field} marker={marker()} />}
              </Match>
            </Switch>
          </Show>
        </svg>
      )}
    </For>
  </g>
);
