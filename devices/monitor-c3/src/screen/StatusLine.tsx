import { Match, Show, Switch } from "solid-js";

import type { Translator } from "@openresus/i18n";

import { entryOf } from "../lookup.js";
import { plainText } from "../plain-text.js";
import { STATUS_LINE } from "./geometry.js";
import { ScreenText } from "./ScreenText.js";
import { BellSymbol, ClockSymbol, HourglassSymbol } from "./symbols/AlarmSymbols.js";
import { ConnectionIcon } from "./symbols/ConnectionIcon.js";
import { BatterySymbol, PlugSymbol } from "./symbols/StatusSymbols.js";
import { TransmissionSymbol } from "./symbols/TransmissionSymbol.js";
import { messageText, missionTimeText, timeOfDayText } from "./text-format.js";
import { ALARM_COLOURS, SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { StatusLine as StatusLineData } from "../machine/index.js";
import type { AlarmColours, PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link StatusLine}. */
export interface StatusLineProps {
  readonly line: StatusLineData;
  readonly palette: PaletteName;
  readonly i18n: Translator;
}

/** Patient label at x 6, capitals at y 6..16 (C3-SCR-008). */
const PATIENT_LABEL = { x: 6, capTop: 6 } as const;
/** The time-block symbol, 14 x 14 px at x 224..237, y 5..18, and its text from x 247 (C3-SCR-009). */
const TIME_SYMBOL = { x: 224, y: 5, size: 14 } as const;
const TIME_TEXT = { x: 247, capTop: 6 } as const;
/** The energy block: symbol 9 x 16 px at x 448..456, y 4..19; text from x 467, capitals at y 7..17 (C3-SCR-011). */
const ENERGY_SYMBOL = { x: 448, y: 4 } as const;
const ENERGY_TEXT = { x: 467, capTop: 7 } as const;
/** The look of an active technical text: x 0..355, the alarm symbol at x 6..19, y 5..18, the text from x 26 (C3-ALM-005). */
const TELEMETRY_SYMBOL = { x: 364, y: 2 } as const;
const TECHNICAL = { width: 356, symbolX: 6, symbolY: 5, textX: 26, capTop: 6 } as const;

const TimeBlock: Component<StatusLineProps> = (props) => {
  const colour = (): string => entryOf(SCREEN_THEME, props.palette).statusText;
  const timeOfDay = (): boolean => props.line.timeBlock.phase === "timeOfDay";
  return (
    <g data-testid="time-block" data-phase={props.line.timeBlock.phase}>
      <Show
        when={timeOfDay()}
        fallback={
          <HourglassSymbol
            x={TIME_SYMBOL.x}
            y={TIME_SYMBOL.y}
            size={TIME_SYMBOL.size}
            colour={colour()}
          />
        }
      >
        <ClockSymbol
          x={TIME_SYMBOL.x}
          y={TIME_SYMBOL.y}
          size={TIME_SYMBOL.size}
          colour={colour()}
        />
      </Show>
      <ScreenText
        textClass="text"
        x={TIME_TEXT.x}
        y={baselineOf(TIME_TEXT.capTop, "text")}
        fill={colour()}
      >
        {timeOfDay()
          ? timeOfDayText(props.line.timeBlock.wallEpochMs)
          : missionTimeText(props.line.timeBlock.missionMs)}
      </ScreenText>
    </g>
  );
};

const EnergyBlock: Component<StatusLineProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const block = (): StatusLineData["powerBlock"] => props.line.powerBlock;
  return (
    <g data-testid="energy-block" data-form={block().form}>
      <Show
        when={block().form === "battery"}
        fallback={
          <PlugSymbol
            x={ENERGY_SYMBOL.x}
            y={ENERGY_SYMBOL.y}
            colour={theme().statusText}
            cutout={theme().statusFill}
            charging={block().plugCharging}
          />
        }
      >
        <BatterySymbol
          x={ENERGY_SYMBOL.x}
          y={ENERGY_SYMBOL.y}
          colour={theme().statusText}
          bars={block().bars}
        />
      </Show>
      <ScreenText
        textClass="text"
        x={ENERGY_TEXT.x}
        y={baselineOf(ENERGY_TEXT.capTop, "text")}
        fill={theme().statusText}
      >
        {block().form === "battery"
          ? props.i18n.t("device.monitorC3.status.runTime", { n: block().minutes })
          : props.i18n.t("device.monitorC3.status.charge", { n: block().percent })}
      </ScreenText>
    </g>
  );
};

/** The technical text over the left part of the line (C3-ALM-005, C3-MSG-013). */
const TechnicalText: Component<StatusLineProps> = (props) => {
  const selection = (): NonNullable<StatusLineData["technical"]> | undefined =>
    props.line.technical;
  return (
    <Show when={selection()}>
      {(current) => {
        const colours = (): AlarmColours =>
          entryOf(entryOf(ALARM_COLOURS, props.palette), current().priority);
        return (
          <g data-testid="technical-text" data-priority={current().priority}>
            <rect
              x={STATUS_LINE.x}
              y={STATUS_LINE.y}
              width={TECHNICAL.width}
              height={STATUS_LINE.height}
              fill={colours().fill}
            />
            <BellSymbol x={TECHNICAL.symbolX} y={TECHNICAL.symbolY} colour={colours().text} />
            <ScreenText
              textClass="text"
              x={TECHNICAL.textX}
              y={baselineOf(TECHNICAL.capTop, "text")}
              fill={colours().text}
            >
              {`(${String(current().count)}) ${current().marks} ${messageText(props.i18n, current().textKey, current().entry.params)}`}
            </ScreenText>
          </g>
        );
      }}
    </Show>
  );
};

/**
 * The status/alarm line (C3-SCR-007 to C3-SCR-015): the patient label, the time block, the empty
 * telemetry area, the energy block and the connection icon; an active technical text covers the
 * patient label and the time block (C3-SCR-015, C3-ALM-005). Physiological alarm texts never
 * appear.
 */
export const StatusLine: Component<StatusLineProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  return (
    <g data-testid="status-line">
      <rect
        x={STATUS_LINE.x}
        y={STATUS_LINE.y}
        width={STATUS_LINE.width}
        height={STATUS_LINE.height}
        fill={theme().statusFill}
      />
      <Switch>
        <Match when={props.line.technical === undefined}>
          <ScreenText
            textClass="text"
            x={PATIENT_LABEL.x}
            y={baselineOf(PATIENT_LABEL.capTop, "text")}
            fill={theme().statusText}
          >
            {plainText(props.i18n, props.line.patientLabelKey)}
          </ScreenText>
          <TimeBlock {...props} />
        </Match>
        <Match when={props.line.technical !== undefined}>
          <TechnicalText {...props} />
        </Match>
      </Switch>
      <Show when={props.line.telemetry}>
        {(telemetry) => (
          <Show when={telemetry().visible}>
            <TransmissionSymbol
              x={TELEMETRY_SYMBOL.x}
              y={TELEMETRY_SYMBOL.y}
              colour={theme().statusText}
              phase={telemetry().phase}
            />
          </Show>
        )}
      </Show>
      <EnergyBlock {...props} />
      <ConnectionIcon colour={theme().statusText} cutout={theme().statusFill} />
    </g>
  );
};
