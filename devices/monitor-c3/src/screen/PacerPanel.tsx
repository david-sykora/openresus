import { Show } from "solid-js";

import type { TranslationKey, Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import {
  FIELD_LABEL_CAP_TOP,
  FREQUENCY_BOX,
  FREQUENCY_UNIT_END_X,
  INTENSITY_BOX,
  INTENSITY_UNIT_END_X,
  LABEL_INSET_PX,
  LEFT_COLUMN_X,
  PACER_LINE_1_CAP_TOP,
  PACER_LINE_2_CAP_TOP,
  PACER_LINE_3_CAP_TOP,
  VALUE_BASELINE_Y,
} from "./pacer-layout.js";
import { PACER_THEME } from "./pacer-theme.js";
import { ScreenText, faceClass } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TEXT_STYLES, baselineOf } from "./typography.js";

import type { PacerDisplay } from "../machine/index.js";
import type { PixelRect } from "./geometry.js";
import type { PacerPalette } from "./pacer-theme.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link PacerPanel}. */
export interface PacerPanelProps {
  readonly display: PacerDisplay;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** Props of {@link ValueBox}. */
interface ValueBoxProps {
  /** `intensity` or `frequency`, for the tests and the readers of the DOM. */
  readonly field: "intensity" | "frequency";
  readonly box: PixelRect;
  readonly labelKey: TranslationKey;
  readonly unitKey: TranslationKey;
  readonly unitEndX: number;
  readonly value: number;
  readonly selected: boolean;
  readonly theme: ScreenPalette;
  readonly pacer: PacerPalette;
  readonly i18n: Translator;
}

/**
 * One value field: the bold label above a box with a 1 px outline, and the value right-aligned in
 * large condensed digits followed without a space by the smaller unit. The selected box is filled
 * with the selection colour and shows the value in the colour of the panel (C3-PAC-011, C3-PAC-012,
 * C3-PAC-018, C3-PAC-019, C3-PAC-025).
 */
const ValueBox: Component<ValueBoxProps> = (props) => {
  const valueStyle = TEXT_STYLES.pacerValue;
  const unitStyle = TEXT_STYLES.pacerUnit;
  return (
    <g data-testid="pacer-field" data-field={props.field} data-selected={String(props.selected)}>
      <ScreenText
        textClass="message"
        x={props.box.x + LABEL_INSET_PX}
        y={baselineOf(FIELD_LABEL_CAP_TOP, "message")}
        fill={props.theme.pacerText}
      >
        {plainText(props.i18n, props.labelKey)}
      </ScreenText>
      <rect
        data-testid="pacer-box"
        x={props.box.x + 0.5}
        y={props.box.y + 0.5}
        width={props.box.width - 1}
        height={props.box.height - 1}
        fill={props.selected ? props.pacer.selectedFill : "none"}
        stroke={props.pacer.outline}
        stroke-width="1"
      />
      <text
        data-testid="pacer-value"
        x={props.unitEndX}
        y={VALUE_BASELINE_Y}
        text-anchor="end"
        fill={props.selected ? props.pacer.selectedValue : props.theme.pacerText}
      >
        <tspan class={faceClass(valueStyle.face)} font-size={String(valueStyle.sizePx)}>
          {String(props.value)}
        </tspan>
        <tspan class={faceClass(unitStyle.face)} font-size={String(unitStyle.sizePx)}>
          {plainText(props.i18n, props.unitKey)}
        </tspan>
      </text>
    </g>
  );
};

/** Props of {@link LeftColumn}. */
interface LeftColumnProps extends PacerPanelProps {
  readonly fill: string;
}

/** The left column: `Pacer`, the mode, and `(OVERDRIVE)` under `DEMAND` while OVERDRIVE is selected (C3-PAC-010). */
const LeftColumn: Component<LeftColumnProps> = (props) => (
  <g data-testid="pacer-left-column">
    <ScreenText
      textClass="message"
      x={LEFT_COLUMN_X}
      y={baselineOf(PACER_LINE_1_CAP_TOP, "message")}
      fill={props.fill}
    >
      {plainText(props.i18n, "device.monitorC3.msg.labelPacer")}
    </ScreenText>
    <ScreenText
      textClass="message"
      x={LEFT_COLUMN_X}
      y={baselineOf(PACER_LINE_2_CAP_TOP, "message")}
      fill={props.fill}
    >
      {plainText(
        props.i18n,
        props.display.mode === "fix"
          ? "device.monitorC3.msg.labelFix"
          : "device.monitorC3.msg.labelDemand",
      )}
    </ScreenText>
    <Show when={props.display.overdrive}>
      <ScreenText
        textClass="message"
        x={LEFT_COLUMN_X}
        y={baselineOf(PACER_LINE_3_CAP_TOP, "message")}
        fill={props.fill}
      >
        {plainText(props.i18n, "device.monitorC3.msg.labelOverdrive")}
      </ScreenText>
    </Show>
  </g>
);

/**
 * The pacer panel on the panel colour: the left column and the two value fields (C3-PAC-009 to
 * C3-PAC-012). It draws what the machine gives it and decides nothing (UI-41); the panel fill, the
 * divider with the instruction line and the softkey line are drawn by their own components.
 */
export const PacerPanel: Component<PacerPanelProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const pacer = (): PacerPalette => entryOf(PACER_THEME, props.palette);
  return (
    <g data-testid="pacer-panel">
      <LeftColumn {...props} fill={theme().pacerText} />
      <ValueBox
        field="intensity"
        box={INTENSITY_BOX}
        labelKey="device.monitorC3.msg.labelIntensity"
        unitKey="device.monitorC3.unit.mA"
        unitEndX={INTENSITY_UNIT_END_X}
        value={props.display.intensityMa}
        selected={props.display.selected === "intensity"}
        theme={theme()}
        pacer={pacer()}
        i18n={props.i18n}
      />
      <ValueBox
        field="frequency"
        box={FREQUENCY_BOX}
        labelKey="device.monitorC3.msg.labelFrequency"
        unitKey="device.monitorC3.unit.panelPerMin"
        unitEndX={FREQUENCY_UNIT_END_X}
        value={props.display.frequency}
        selected={props.display.selected === "frequency"}
        theme={theme()}
        pacer={pacer()}
        i18n={props.i18n}
      />
    </g>
  );
};
