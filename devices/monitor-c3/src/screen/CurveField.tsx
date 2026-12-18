import { Show } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { Co2Axis } from "./Co2Axis.js";
import { ScreenText } from "./ScreenText.js";
import { HeartSymbol } from "./symbols/EcgSymbols.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { Co2Unit } from "../monitoring/co2.js";
import type { CurveView } from "./curve-view.js";
import type { PixelRect } from "./geometry.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/**
 * The anatomy of a curve field. The x positions are screen positions, the y positions are offsets
 * from the top of the field (C3-SCR-027, C3-SCR-028, C3-SCR-033): the label at x 3 with capitals at
 * y +4..+12; the unit line at y +19..+27; the calibration mark from x 5 to x 25, rising at x 10 and
 * falling at x 20, baseline at y +82 and top at y +46, with its `1mV` label at x 6 and capitals at
 * y +85..+91; the trace area from x 31 to x 638 (C3-SCR-030; C3-ECG-012 and SC-043 say x 32, OQ-537).
 */
export const CURVE_ANATOMY = {
  labelX: 3,
  labelCapTop: 4,
  unitCapTop: 19,
  calibration: { left: 5, rise: 10, fall: 20, right: 25, baselineY: 82, topY: 46 },
  calibrationLabelX: 6,
  calibrationLabelCapTop: 85,
  traceLeft: 31,
  traceRight: 638,
  /** The dashed baseline of a curve without a signal lies at y +47, the vertical centre (C3-SCR-033). */
  baselineY: 47,
  /** The heart symbol of curve field 1: 14 x 14 px at x 61..74, y +7..+20 (C3-ECG-007). */
  heart: { x: 61, y: 7 },
  /** The framed `20Hz` box right of the heart: x 127..168, y +3..+20 (C3-ECG-016). */
  filterBox: { x: 127, y: 3, width: 42, height: 18 },
} as const;

/** Props of the fill of a curve field. */
export interface CurveFillProps {
  readonly rect: PixelRect;
  readonly palette: PaletteName;
  readonly highlighted: boolean;
}

/**
 * The fill of a curve field inside its separators: the background, or `fieldHighlight` while the
 * field is highlighted; the trace runs over it and the erase gap shows it (C3-SCR-030, C3-SCR-047).
 */
export const CurveFieldFill: Component<CurveFillProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  return (
    <rect
      data-testid="curve-fill"
      x={props.rect.x}
      y={props.rect.y}
      width={props.rect.width}
      height={props.rect.height}
      fill={props.highlighted ? theme().fieldHighlight : theme().background}
    />
  );
};

/** Props of {@link CurveFieldLabels}. */
export interface CurveLabelsProps {
  readonly view: CurveView;
  readonly rect: PixelRect;
  readonly palette: PaletteName;
  readonly i18n: Translator;
  /** Texts of an area after the label, for example `No Sensor` (C3-MSG-020). */
  readonly afterLabel: readonly string[];
  /** The heart symbol and the `20Hz` box of curve field 1 (C3-SCR-029). */
  readonly extras?: CurveExtras | undefined;
}

/** Props of {@link CalibrationMark}. */
interface CalibrationMarkProps {
  /** Top of the curve field. */
  readonly top: number;
  readonly colour: string;
  /** The text `1mV` or `0.5mV`. */
  readonly label: string;
  /** The height of the pulse in px, 37 at gain `x1` (C3-ECG-011). */
  readonly heightPx: number;
}

/** The calibration mark and its label (C3-SCR-028, C3-ECG-011). */
const CalibrationMark: Component<CalibrationMarkProps> = (props) => {
  const c = CURVE_ANATOMY.calibration;
  const base = (): number => props.top + c.baselineY + 0.5;
  const high = (): number => props.top + c.baselineY - (props.heightPx - 1) + 0.5;
  return (
    <g data-testid="calibration-mark">
      <polyline
        fill="none"
        stroke={props.colour}
        stroke-width="1"
        points={`${String(c.left)},${String(base())} ${String(c.rise + 0.5)},${String(base())} ${String(c.rise + 0.5)},${String(high())} ${String(c.fall + 0.5)},${String(high())} ${String(c.fall + 0.5)},${String(base())} ${String(c.right + 1)},${String(base())}`}
      />
      <ScreenText
        textClass="unit"
        x={CURVE_ANATOMY.calibrationLabelX}
        y={baselineOf(props.top + CURVE_ANATOMY.calibrationLabelCapTop, "unit")}
        fill={props.colour}
      >
        {props.label}
      </ScreenText>
    </g>
  );
};

/** The extras of curve field 1 in the label row (C3-SCR-029): the heart symbol and the `20Hz` box. */
export interface CurveExtras {
  /** What the heart symbol shows: nothing, or the colour of the beats (C3-ECG-007, C3-SPO-010). */
  readonly heart: "off" | "ecg" | "spo2";
  /** The framed `20Hz` box is drawn while the filter is on (C3-ECG-016). */
  readonly filterBox: boolean;
}

/** Props of {@link LabelRowExtras}. */
interface LabelRowExtrasProps {
  readonly top: number;
  readonly extras: CurveExtras;
  readonly ecg: string;
  readonly spo2: string;
  readonly filterText: string;
}

/** The heart symbol and the `20Hz` box right of the label of curve field 1. */
const LabelRowExtras: Component<LabelRowExtrasProps> = (props) => {
  const box = CURVE_ANATOMY.filterBox;
  return (
    <>
      <Show when={props.extras.heart !== "off"}>
        <HeartSymbol
          x={CURVE_ANATOMY.heart.x}
          y={props.top + CURVE_ANATOMY.heart.y}
          colour={props.extras.heart === "spo2" ? props.spo2 : props.ecg}
        />
      </Show>
      <Show when={props.extras.filterBox}>
        <g data-testid="filter-box">
          <rect
            x={box.x + 0.5}
            y={props.top + box.y + 0.5}
            width={box.width - 1}
            height={box.height - 1}
            fill="none"
            stroke={props.ecg}
            stroke-width="1"
          />
          <ScreenText
            textClass="unit"
            anchor="middle"
            x={box.x + box.width / 2}
            y={baselineOf(props.top + box.y + 6, "unit")}
            fill={props.ecg}
          >
            {props.filterText}
          </ScreenText>
        </g>
      </Show>
    </>
  );
};

/** The number text of an axis label: an integer in mmHg, one decimal in kPa with the separator of the language (C3-CO2-005, C3-SCR-034). */
function axisNumber(i18n: Translator, value: number, unit: Co2Unit): string {
  return unit === "mmHg"
    ? String(value)
    : i18n.formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

/** Props of {@link CurveDecorations}. */
interface CurveDecorationsProps {
  readonly view: CurveView;
  readonly rect: PixelRect;
  readonly palette: PaletteName;
  readonly i18n: Translator;
  readonly extras?: CurveExtras | undefined;
}

/** The calibration mark of an ECG curve, the scale axis of the CO2 curve and the extras of curve field 1. */
const CurveDecorations: Component<CurveDecorationsProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const colour = (): string => entryOf(theme(), props.view.token);
  return (
    <>
      <Show when={props.view.calibration}>
        {(mark) => (
          <CalibrationMark
            top={props.rect.y}
            colour={colour()}
            heightPx={mark().heightPx}
            label={plainText(
              props.i18n,
              mark().halfMillivolt
                ? "device.monitorC3.curve.calibrationHalf"
                : "device.monitorC3.curve.calibration",
            )}
          />
        )}
      </Show>
      <Show when={props.view.axis}>
        {(axis) => (
          <Co2Axis
            top={props.rect.y}
            colour={colour()}
            mid={axisNumber(props.i18n, axis().mid, axis().unit)}
            zero={axisNumber(props.i18n, 0, axis().unit)}
          />
        )}
      </Show>
      <Show when={props.extras}>
        {(extras) => (
          <LabelRowExtras
            top={props.rect.y}
            extras={extras()}
            ecg={colour()}
            spo2={theme().spo2}
            filterText={plainText(props.i18n, "device.monitorC3.curve.filterBox")}
          />
        )}
      </Show>
    </>
  );
};

/**
 * The label row, the unit line, the calibration mark and the scale axis of a curve field
 * (C3-SCR-027, C3-SCR-028, C3-SCR-031). The label carries no gain. Texts of an area that follow
 * the label stand in the same line after a space. Curve field 1 has the extras of the label row.
 */
export const CurveFieldLabels: Component<CurveLabelsProps> = (props) => {
  const colour = (): string => entryOf(entryOf(SCREEN_THEME, props.palette), props.view.token);
  const labelText = (): string =>
    [plainText(props.i18n, props.view.labelKey), ...props.afterLabel].join(" ");
  return (
    <g data-testid="curve-labels" data-field={props.view.field}>
      <ScreenText
        textClass="label"
        x={CURVE_ANATOMY.labelX}
        y={baselineOf(props.rect.y + CURVE_ANATOMY.labelCapTop, "label")}
        fill={colour()}
      >
        {labelText()}
      </ScreenText>
      <Show when={props.view.unitKey}>
        {(unitKey) => (
          <ScreenText
            textClass="unit"
            x={CURVE_ANATOMY.labelX}
            y={baselineOf(props.rect.y + CURVE_ANATOMY.unitCapTop, "unit")}
            fill={colour()}
          >
            {plainText(props.i18n, unitKey())}
          </ScreenText>
        )}
      </Show>
      <CurveDecorations
        view={props.view}
        rect={props.rect}
        palette={props.palette}
        i18n={props.i18n}
        extras={props.extras}
      />
    </g>
  );
};
