import { Match, Show, Switch } from "solid-js";

import { entryOf } from "../lookup.js";
import { ValueArea } from "./ParameterValue.js";
import { ScreenText } from "./ScreenText.js";
import {
  ALARM_SLOT_SIDE_PX,
  BellOffSymbol,
  ClockSymbol,
  HourglassSymbol,
} from "./symbols/AlarmSymbols.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { PixelRect } from "./geometry.js";
import type { NibpFieldView } from "./NibpFieldValue.js";
import type { ParameterView } from "./parameter-view.js";
import type { AlarmSymbolKind } from "./symbols/AlarmSymbols.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link ParameterField}. */
export interface ParameterFieldProps {
  readonly view: ParameterView;
  readonly rect: PixelRect;
  readonly palette: PaletteName;
  /** The field is highlighted: it is filled with `fieldHighlight` (C3-SCR-047). */
  readonly highlighted: boolean;
  /** What the alarm slot shows; the crossed bell in v1 (C3-ALM-002, C3-ALM-004). */
  readonly symbol: AlarmSymbolKind;
  /** The value text; `undefined` shows the no-value bars (C3-SCR-032). */
  readonly value?: string | undefined;
  /** How far the pulse-signal bar of the SpO2 field is filled, 0 to 1 (C3-SPO-001). */
  readonly barShare?: number | undefined;
  /** Texts of an area in the value position, centred line by line (C3-MSG-020). */
  readonly valueLines?: readonly string[] | undefined;
  /** What the NIBP field shows besides its label and unit (C3-NBP-018). */
  readonly nibp?: NibpFieldView | undefined;
}

/**
 * The anatomy of a parameter field, offsets from the top-left pixel of the field (C3-SCR-021,
 * C3-SCR-023): label at x +3 with capitals at y +6..+14; the alarm symbol 13 x 11 px at
 * x +109..+121, y +4..+14; unit at x +4 with capitals at y +35..+41; the limits right-aligned to
 * x +121 at y +22..+28 and +35..+41; the empty pulse bar of the SpO2 field 24 x 11 px at
 * x +20..+43, y +32..+42.
 */
const ANATOMY = {
  labelX: 3,
  labelCapTop: 6,
  symbolX: 109,
  symbolY: 4,
  unitX: 4,
  unitCapTop: 35,
  limitRightX: 122,
  upperLimitCapTop: 22,
  lowerLimitCapTop: 35,
  pulseBar: { x: 20, y: 32, width: 24, height: 11 },
} as const;

/** Props of the parts of a field that need the colour. */
interface FieldPartProps {
  readonly rect: PixelRect;
  readonly colour: string;
}

/** Props of {@link AlarmSlot}. */
interface AlarmSlotProps extends FieldPartProps {
  readonly symbol: AlarmSymbolKind;
}

/** The alarm slot: the crossed bell, the hourglass or the clock (C3-ALM-002, C3-ALM-004). */
const AlarmSlot: Component<AlarmSlotProps> = (props) => (
  <Switch>
    <Match when={props.symbol === "bellOff"}>
      <BellOffSymbol
        x={props.rect.x + ANATOMY.symbolX}
        y={props.rect.y + ANATOMY.symbolY}
        colour={props.colour}
      />
    </Match>
    <Match when={props.symbol === "hourglass"}>
      <HourglassSymbol
        x={props.rect.x + ANATOMY.symbolX + 1}
        y={props.rect.y + ANATOMY.symbolY}
        size={ALARM_SLOT_SIDE_PX}
        colour={props.colour}
      />
    </Match>
    <Match when={props.symbol === "clock"}>
      <ClockSymbol
        x={props.rect.x + ANATOMY.symbolX + 1}
        y={props.rect.y + ANATOMY.symbolY}
        size={ALARM_SLOT_SIDE_PX}
        colour={props.colour}
      />
    </Match>
  </Switch>
);

/** Props of {@link Limits}. */
interface LimitsProps extends FieldPartProps {
  readonly upper: string;
  readonly lower: string;
}

/** The limits, upper above lower, right-aligned (C3-SCR-021, C3-ALM-003). */
const Limits: Component<LimitsProps> = (props) => (
  <>
    <ScreenText
      textClass="unit"
      anchor="end"
      x={props.rect.x + ANATOMY.limitRightX}
      y={baselineOf(props.rect.y + ANATOMY.upperLimitCapTop, "unit")}
      fill={props.colour}
    >
      {props.upper}
    </ScreenText>
    <ScreenText
      textClass="unit"
      anchor="end"
      x={props.rect.x + ANATOMY.limitRightX}
      y={baselineOf(props.rect.y + ANATOMY.lowerLimitCapTop, "unit")}
      fill={props.colour}
    >
      {props.lower}
    </ScreenText>
  </>
);

/** Props of {@link PulseBar}. */
interface PulseBarProps {
  readonly rect: PixelRect;
  readonly outline: string;
  readonly fill: string;
  /** How far the bar is filled from the left, 0 to 1. */
  readonly share: number;
}

/**
 * The pulse-signal bar of the SpO2 field: a 1 px outline, filled from the left in proportion to
 * the signal (C3-SCR-023, C3-SPO-001).
 */
const PulseBar: Component<PulseBarProps> = (props) => {
  const inner = (): number => ANATOMY.pulseBar.width - 2;
  return (
    <g data-testid="pulse-bar-group">
      <rect
        data-testid="pulse-bar"
        x={props.rect.x + ANATOMY.pulseBar.x + 0.5}
        y={props.rect.y + ANATOMY.pulseBar.y + 0.5}
        width={ANATOMY.pulseBar.width - 1}
        height={ANATOMY.pulseBar.height - 1}
        fill="none"
        stroke={props.outline}
        stroke-width="1"
      />
      <Show when={Math.round(props.share * inner()) > 0}>
        <rect
          data-testid="pulse-bar-fill"
          x={props.rect.x + ANATOMY.pulseBar.x + 1}
          y={props.rect.y + ANATOMY.pulseBar.y + 1}
          width={Math.round(props.share * inner())}
          height={ANATOMY.pulseBar.height - 2}
          fill={props.fill}
        />
      </Show>
    </g>
  );
};

/**
 * One parameter field (C3-SCR-021, C3-SCR-024, C3-ALM-002, C3-ALM-003): label, unit, the alarm
 * symbol, the limits printed upper above lower, and the value or the no-value look. The field is
 * always drawn, whether or not a sensor is attached (C3-SCR-016), and never in alarm inversion
 * (C3-SCR-024).
 */
export const ParameterField: Component<ParameterFieldProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const colour = (): string => entryOf(theme(), props.view.token);
  return (
    <g data-testid="parameter-field" data-field={props.view.field}>
      <rect
        x={props.rect.x}
        y={props.rect.y}
        width={props.rect.width}
        height={props.rect.height}
        fill={props.highlighted ? theme().fieldHighlight : theme().background}
      />
      <ScreenText
        textClass="label"
        x={props.rect.x + ANATOMY.labelX}
        y={baselineOf(props.rect.y + ANATOMY.labelCapTop, "label")}
        fill={colour()}
      >
        {props.view.label}
      </ScreenText>
      <AlarmSlot rect={props.rect} colour={colour()} symbol={props.symbol} />
      <ValueArea
        rect={props.rect}
        colour={colour()}
        kind={props.view.kind}
        value={props.value}
        lines={props.valueLines ?? []}
        nibp={props.nibp}
      />
      <ScreenText
        textClass="unit"
        x={props.rect.x + ANATOMY.unitX}
        y={baselineOf(props.rect.y + ANATOMY.unitCapTop, "unit")}
        fill={colour()}
      >
        {props.view.unit}
      </ScreenText>
      <Show when={props.view.limits}>
        {(limits) => (
          <Limits
            rect={props.rect}
            colour={colour()}
            upper={limits().upper}
            lower={limits().lower}
          />
        )}
      </Show>
      <Show when={props.view.kind === "spo2"}>
        <PulseBar
          rect={props.rect}
          outline={theme().pulseBarOutline}
          fill={colour()}
          share={props.barShare ?? 0}
        />
      </Show>
    </g>
  );
};
