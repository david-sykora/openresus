import { Show } from "solid-js";

import { displayedValueOf } from "../alarm/displayed-values.js";
import { limitText, rangeOf } from "../alarm/limit-ranges.js";
import { TEXT_INSET_PX } from "../menus/alarm-geometry.js";
import { plainText } from "../plain-text.js";
import {
  BAR_PARTS,
  SCALE_PARTS,
  barColumnOf,
  barLineTrackOf,
  barTrackOf,
  lineTopOf,
  parameterColourOf,
  scaleFraction,
  scaleTrackOf,
} from "./alarm-panel-layout.js";
import { labelLines, LABEL_BREAK } from "./label-lines.js";
import { Label } from "./Label.js";
import { textColour } from "./panel-control-support.js";
import { ButtonBody } from "./PanelButtons.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";
import { NO_VALUE_TEXT, numberText } from "./value-format.js";

import type { LimitField, LimitSetting } from "../alarm/alarm-settings.js";
import type { LimitValue } from "../alarm/limit-ranges.js";
import type {
  BandControl,
  BarControl,
  PanelValues,
  ScaleControl,
  TextControl,
} from "../menus/menu-definition.js";
import type { ScreenBox } from "./layout.js";
import type { ControlViewProps } from "./panel-control-support.js";
import type { Component } from "solid-js";

/**
 * The views of the controls that only the alarm pages have: the bar of
 * `Alarm Limits` (B8-ALM-163, B8-ALM-164), the scale of an `Alarms` column (B8-ALM-182), a text and the
 * band of a table row (B8-ALM-181). They draw what the panel values say and take no input (UI-41).
 */

/** The displayed value of an alarm, `undefined` for dashes or while the screen gives none. */
function shownValue(values: PanelValues, field: LimitField): number | undefined {
  return values.displayed === undefined ? undefined : displayedValueOf(values.displayed, field);
}

/** The colour of the line of a parameter. */
function lineColour(field: LimitField): string {
  const { [parameterColourOf(field)]: colour } = SCREEN_THEME;
  return colour;
}

/** The limits of an alarm for the bar: both `off` while the panel gives none. */
function limitsOf(values: PanelValues, field: LimitField): Pick<LimitSetting, "high" | "low"> {
  return values.limits?.get(field) ?? { high: "off", low: "off" };
}

/** Props of {@link ValueLine}. */
interface ValueLineProps {
  readonly track: ScreenBox;
  readonly field: LimitField;
  readonly values: PanelValues;
  readonly overhang: number;
  readonly lineHeight: number;
  /** The colour of the line; the parameter colour when omitted. */
  readonly colour?: string | undefined;
  readonly testId: string;
}

/** The line that marks the displayed value on a black bar, in the parameter colour; none without a displayed value; a value of 0 is a displayed value and draws the line at the bottom end (B8-ALM-163, B8-ALM-182). */
const ValueLine: Component<ValueLineProps> = (props) => {
  const range = (): ReturnType<typeof rangeOf> => rangeOf(props.field);
  const fraction = (): number =>
    scaleFraction(shownValue(props.values, props.field) ?? range().min, range().min, range().max);
  return (
    <Show when={shownValue(props.values, props.field) !== undefined}>
      <rect
        data-testid={props.testId}
        x={props.track.left - props.overhang}
        y={lineTopOf(props.track, fraction(), props.lineHeight)}
        width={props.track.width + 2 * props.overhang}
        height={props.lineHeight}
        fill={props.colour ?? lineColour(props.field)}
      />
    </Show>
  );
};

/** Props of {@link BarLimit}. */
interface BarLimitProps {
  readonly box: ScreenBox;
  readonly field: LimitField;
  readonly side: "high" | "low";
  readonly top: number;
  readonly limit: LimitValue;
}

/** One limit of a bar: its number, or for `OFF` the end value of the scale in grey (B8-ALM-164, OQ-1247). */
const BarLimit: Component<BarLimitProps> = (props) => {
  const range = (): ReturnType<typeof rangeOf> => rangeOf(props.field);
  const shown = (): LimitValue =>
    props.limit === "off" ? (props.side === "high" ? range().max : range().min) : props.limit;
  return (
    <ScreenText
      typeClass="tab"
      anchor="middle"
      x={props.box.left + props.box.width / 2}
      y={baselineOf(
        Math.round(props.top + (BAR_PARTS.limitHeight - TYPE_CLASSES.tab.capPx) / 2),
        "tab",
      )}
      fill={props.limit === "off" ? SCREEN_THEME.textDisabled : SCREEN_THEME.menuText}
      testId={`bar-${props.side}`}
    >
      {limitText(range(), shown(), "")}
    </ScreenText>
  );
};

/** Props of {@link BarDivider}. */
interface BarDividerProps {
  readonly box: ScreenBox;
  readonly top: number;
}

/** A 1 px divider of a bar in `panelLine`, as wide as the card (B8-ALM-163). */
const BarDivider: Component<BarDividerProps> = (props) => (
  <rect
    data-testid="bar-divider"
    x={props.box.left}
    y={props.top}
    width={props.box.width}
    height={BAR_PARTS.dividerHeight}
    fill={SCREEN_THEME.panelLine}
  />
);

/** The face of a bar: the `buttonFill` label key with its label and the black column under it (B8-ALM-163). */
const BarFace: Component<ControlViewProps<BarControl>> = (props) => {
  const column = (): ScreenBox => barColumnOf(props.box);
  return (
    <>
      <ButtonBody
        box={{ ...props.box, height: BAR_PARTS.labelHeight }}
        enabled={true}
        active={false}
      />
      <rect
        data-testid="bar-track"
        x={column().left}
        y={column().top}
        width={column().width}
        height={column().height}
        fill={SCREEN_THEME.background}
      />
      <Label
        lines={labelLines(
          plainText(props.i18n, props.control.labelKey),
          "field",
          props.box.width - 2 * BAR_PARTS.labelMargin,
        )}
        typeClass="field"
        anchor="middle"
        x={props.box.left + props.box.width / 2}
        top={props.box.top}
        height={BAR_PARTS.labelHeight}
        pitch={BAR_PARTS.labelPitch}
        fill={SCREEN_THEME.menuText}
        testId="bar-label"
      />
    </>
  );
};

/** The bar of the alarm's limits, a card: the label key on top of a black column with the high limit, a divider, the line of the value, a divider and the low limit (B8-ALM-163). */
export const BarView: Component<ControlViewProps<BarControl>> = (props) => {
  const track = (): ScreenBox => barTrackOf(props.box);
  const limits = (): Pick<LimitSetting, "high" | "low"> =>
    limitsOf(props.values, props.control.field);
  return (
    <g data-testid="alarm-bar" data-field={props.control.field}>
      <BarFace {...props} />
      <BarLimit
        box={props.box}
        field={props.control.field}
        side="high"
        top={props.box.top + BAR_PARTS.labelHeight}
        limit={limits().high}
      />
      <BarDivider box={props.box} top={track().top - BAR_PARTS.dividerHeight} />
      <ValueLine
        track={barLineTrackOf(props.box)}
        field={props.control.field}
        values={props.values}
        overhang={0}
        lineHeight={BAR_PARTS.lineHeight}
        testId="bar-value-line"
      />
      <BarDivider box={props.box} top={track().top + track().height} />
      <BarLimit
        box={props.box}
        field={props.control.field}
        side="low"
        top={props.box.top + props.box.height - BAR_PARTS.limitHeight}
        limit={limits().low}
      />
    </g>
  );
};

/** The numbers and the unit of a column scale: the ends of the range left of the black bar and the unit right of its top (B8-ALM-182). */
const ScaleTexts: Component<ControlViewProps<ScaleControl>> = (props) => {
  const range = (): ReturnType<typeof rangeOf> => rangeOf(props.control.field);
  const colour = (): string => textColour(props.control.enabled);
  const track = (): ScreenBox => scaleTrackOf(props.box);
  const top = (): number => baselineOf(props.box.top, "waveSub");
  const bottom = (): number =>
    baselineOf(props.box.top + props.box.height - TYPE_CLASSES.waveSub.capPx, "waveSub");
  return (
    <>
      <ScreenText
        typeClass="waveSub"
        anchor="end"
        x={track().left - SCALE_PARTS.numberGap}
        y={top()}
        fill={colour()}
        testId="scale-max"
      >
        {limitText(range(), range().max, "")}
      </ScreenText>
      <ScreenText
        typeClass="waveSub"
        anchor="end"
        x={track().left - SCALE_PARTS.numberGap}
        y={bottom()}
        fill={colour()}
        testId="scale-min"
      >
        {limitText(range(), range().min, "")}
      </ScreenText>
      <ScreenText
        typeClass="waveSub"
        x={track().left + track().width + SCALE_PARTS.unitGap}
        y={top()}
        fill={colour()}
        testId="scale-unit"
      >
        {plainText(props.i18n, props.control.unitKey)}
      </ScreenText>
    </>
  );
};

/** The scale of a column: a black bar with the numbers of the ends of the range, the unit and the marker of the displayed value (B8-ALM-182). */
export const ScaleView: Component<ControlViewProps<ScaleControl>> = (props) => {
  const track = (): ScreenBox => scaleTrackOf(props.box);
  return (
    <g
      data-testid="alarm-scale"
      data-field={props.control.field}
      data-enabled={props.control.enabled}
    >
      <rect
        data-testid="scale-track"
        x={track().left}
        y={track().top}
        width={track().width}
        height={track().height}
        fill={SCREEN_THEME.background}
      />
      <ScaleTexts {...props} />
      <ValueLine
        track={track()}
        field={props.control.field}
        values={props.values}
        overhang={SCALE_PARTS.lineOverhang}
        lineHeight={SCALE_PARTS.lineHeight}
        colour={props.control.enabled ? undefined : SCREEN_THEME.textDisabled}
        testId="scale-marker"
      />
    </g>
  );
};

/** The text of a displayed value in a table cell: the whole rate, or dashes (B8-ALM-181). */
function displayedText(values: PanelValues, field: LimitField | undefined): string {
  const value = field === undefined ? undefined : shownValue(values, field);
  return value === undefined ? NO_VALUE_TEXT : numberText(value, 0);
}

/** A text of an alarm page: a heading or the name of a row, in up to two lines, or the displayed value of an alarm (`Value /min`, B8-ALM-181). */
export const TextView: Component<ControlViewProps<TextControl>> = (props) => {
  const lines = (): readonly string[] =>
    props.control.labelKey === undefined
      ? [displayedText(props.values, props.control.field)]
      : plainText(props.i18n, props.control.labelKey).split(LABEL_BREAK);
  const middle = (): boolean => props.control.align === "middle";
  return (
    <Label
      lines={lines()}
      typeClass={props.control.field === undefined ? "field" : "tab"}
      anchor={middle() ? "middle" : "start"}
      x={middle() ? props.box.left + props.box.width / 2 : props.box.left + TEXT_INSET_PX}
      top={props.box.top}
      height={props.box.height}
      pitch={BAR_PARTS.labelPitch}
      fill={textColour(props.control.enabled)}
      testId="alarm-text"
    />
  );
};

/** Props of {@link BandView}. */
export interface BandViewProps {
  readonly control: BandControl;
  readonly box: ScreenBox;
  /** The table row that has the focus; `undefined` for none. */
  readonly highlighted: string | undefined;
}

/** The band behind a table row: `tabSelected` while a control of the row has the focus, nothing otherwise (B8-ALM-181). */
export const BandView: Component<BandViewProps> = (props) => (
  <Show when={props.control.rowId !== undefined && props.control.rowId === props.highlighted}>
    <rect
      data-testid="row-band"
      x={props.box.left}
      y={props.box.top}
      width={props.box.width}
      height={props.box.height}
      fill={SCREEN_THEME.tabSelected}
    />
  </Show>
);
