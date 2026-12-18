import { Index, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  ALARM_OFF_SIZE,
  ALARM_OFF_X_OFFSET,
  BLOCK_LABEL_CAP_OFFSET,
  BLOCK_LABEL_X_OFFSET,
  HEART_X_OFFSET,
  HEART_Y_OFFSET,
  LIMIT_PITCH,
  LIMIT_X_OFFSET,
  NO_VALUE_X_OFFSET,
  VALUE_X_OFFSET,
  limitHighCapTopOf,
  valueCentreOf,
} from "./block-layout.js";
import { PARAMETER_TOKENS } from "./block-model.js";
import { PerfusionMeter, SecondaryLines } from "./MeasuredParts.js";
import { NibpParts } from "./NibpParts.js";
import { noValueBarsOf } from "./no-value-bars.js";
import { PvcsLine } from "./PvcsLine.js";
import { ScreenText } from "./ScreenText.js";
import { AlarmOffMark, HeartSymbol } from "./Symbols.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { BlockView } from "./block-model.js";
import type { PaletteColours } from "./palette.js";
import type { Component } from "solid-js";

export { noValueBarsOf } from "./no-value-bars.js";
export type { NoValueBar } from "./no-value-bars.js";

/** Props of {@link ParameterBlock}. */
export interface ParameterBlockProps {
  readonly view: BlockView;
  readonly colours: PaletteColours;
}

/** Props of the parts of a block that need the vertical centre of its value. */
interface CentredBlockProps extends ParameterBlockProps {
  readonly centre: number;
}

/** The pair of limits, high above low, right-aligned at block left + 35 and 25 px apart (D3-SCR-040). */
const Limits: Component<ParameterBlockProps> = (props) => {
  const x = (): number => props.view.box.left + LIMIT_X_OFFSET;
  const highY = (): number =>
    baselineOf(limitHighCapTopOf(props.view.box, props.view.id), "blockLabel");
  const dim = (): string => props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).dim];
  return (
    <Show when={props.view.limits}>
      {(limits) => (
        <>
          <Show when={!props.view.hide.high}>
            <ScreenText
              typeClass="blockLabel"
              x={x()}
              y={highY()}
              fill={dim()}
              anchor="end"
              testId="limit-high"
            >
              {limits().high}
            </ScreenText>
          </Show>
          <Show when={!props.view.hide.low}>
            <ScreenText
              typeClass="blockLabel"
              x={x()}
              y={highY() + LIMIT_PITCH}
              fill={dim()}
              anchor="end"
              testId="limit-low"
            >
              {limits().low}
            </ScreenText>
          </Show>
        </>
      )}
    </Show>
  );
};

/** The no-value bars of the main value slot (D3-SCR-041, D3-SCR-042): drawn while the block has a value slot and no value. */
const NoValue: Component<CentredBlockProps> = (props) => (
  <Show
    when={
      props.view.valueClass !== undefined &&
      !props.view.hide.value &&
      props.view.value === undefined
    }
  >
    <Index
      each={noValueBarsOf(
        props.view.box.left + NO_VALUE_X_OFFSET,
        props.centre,
        props.view.valueClass ?? "valueL",
        props.view.valueRight,
      )}
    >
      {(bar) => (
        <rect
          x={bar().x}
          y={bar().y}
          width={bar().width}
          height={bar().height}
          fill={props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).value]}
          data-testid="no-value-bar"
        />
      )}
    </Index>
  </Show>
);

/**
 * The main value (D3-SCR-041): left-aligned at block left + 44, its digits centred vertically in the
 * block below the label line, so the baseline is the centre plus half the digit height.
 */
const Value: Component<CentredBlockProps> = (props) => (
  <Show
    when={
      props.view.valueClass !== undefined &&
      !props.view.hide.value &&
      props.view.value !== undefined
    }
  >
    <ScreenText
      typeClass={props.view.valueClass ?? "valueL"}
      x={props.view.box.left + VALUE_X_OFFSET}
      y={props.centre + entryOf(TYPE_CLASSES, props.view.valueClass ?? "valueL").heightPx / 2}
      fill={props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).value]}
      testId="block-value"
    >
      {props.view.value ?? ""}
    </ScreenText>
  </Show>
);

/**
 * One parameter block (D3-SCR-039 to D3-SCR-046): the label left at block left + 7 and the unit
 * right-aligned at block right - 7 (cap top at block top + 8), the limits or, while the alarm of
 * the parameter is off, the alarm-off mark, the main value or its no-value look, and the heart.
 * The ECG block also has the line `PVCs`, the SpO2 block the perfusion meter and the CO2
 * block the `awRR` and `Fi` lines and the NIBP block its mode text, values, time and prompt.
 */
export const ParameterBlock: Component<ParameterBlockProps> = (props) => {
  const centre = (): number => valueCentreOf(props.view.box, props.view.id);
  const colour = (): string => props.colours[entryOf(PARAMETER_TOKENS, props.view.parameter).value];
  const labelY = (): number =>
    baselineOf(props.view.box.top + BLOCK_LABEL_CAP_OFFSET, "blockLabel");
  return (
    <g data-testid={`block-${props.view.id}`} data-parameter={props.view.parameter}>
      <ScreenText
        typeClass="blockLabel"
        x={props.view.box.left + BLOCK_LABEL_X_OFFSET}
        y={labelY()}
        fill={colour()}
        testId="block-label"
      >
        {props.view.label}
      </ScreenText>
      <ScreenText
        typeClass="blockLabel"
        x={props.view.unitX}
        y={labelY()}
        fill={colour()}
        anchor="end"
        testId="block-unit"
      >
        {props.view.unit}
      </ScreenText>
      <Limits view={props.view} colours={props.colours} />
      <Show when={props.view.alarmOff}>
        <AlarmOffMark
          x={props.view.box.left + ALARM_OFF_X_OFFSET - ALARM_OFF_SIZE / 2}
          y={centre() - ALARM_OFF_SIZE / 2}
          colours={props.colours}
        />
      </Show>
      <NoValue view={props.view} colours={props.colours} centre={centre()} />
      <Value view={props.view} colours={props.colours} centre={centre()} />
      <PvcsLine view={props.view} colours={props.colours} />
      <PerfusionMeter view={props.view} colours={props.colours} />
      <SecondaryLines view={props.view} colours={props.colours} />
      <NibpParts view={props.view} colours={props.colours} />
      <Show when={props.view.heart}>
        <HeartSymbol
          x={props.view.box.left + HEART_X_OFFSET}
          y={props.view.box.top + HEART_Y_OFFSET}
          colours={props.colours}
        />
      </Show>
    </g>
  );
};
