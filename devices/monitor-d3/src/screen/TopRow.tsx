import { Show } from "solid-js";

import { AlarmStatusSymbol } from "./AlarmStatusSymbol.js";
import {
  ALARM_TEXT_CUT_INSET,
  CATEGORY_CAP_TOP,
  CATEGORY_CENTRE_X,
  DATE_TIME_CAP_TOP,
  DATE_TIME_X,
  PHYS_BOX,
  PHYS_STATUS_TEXT_X,
  PHYS_TEXT_X,
  TECH_BOX,
  TECH_TEXT_X,
  TOP_MESSAGE_CAP_TOP,
  TOP_SEPARATOR,
  boxOf,
} from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxRect } from "./Shapes.js";
import { PacedSymbol, BatterySymbol } from "./Symbols.js";
import { baselineOf } from "./typography.js";

import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { AlarmAreaView, AlarmLevel, TopRowView } from "./screen-views.js";
import type { Component } from "solid-js";

/** The fill token of an alarm box by area and level (D3-SCR-027). */
function fillOf(area: "phys" | "tech", level: AlarmLevel, colours: PaletteColours): string {
  if (level === "high") {
    return colours.alarmHighFill;
  }
  if (level === "medium" || area === "phys") {
    return colours.alarmMediumFill;
  }
  return colours.alarmTechLowFill;
}

/** Props of {@link AlarmArea}. */
export interface AlarmAreaProps {
  readonly area: "phys" | "tech";
  readonly view: AlarmAreaView;
  readonly colours: PaletteColours;
}

/** The right end of the visible text of an alarm area: the box's right edge minus 4 px (D3-SCR-027). */
export function alarmTextCutOf(box: Box): number {
  return box.right - ALARM_TEXT_CUT_INSET;
}

/**
 * One alarm area (D3-SCR-025 to D3-SCR-027): a message is a box in the fill of its level with its
 * text in `alarmText` at x 280 (physiological) or x 528 (technical), cap y 15..28; a status text or a
 * prompt message is the text in `text` without a box, from x 272 in the physiological area. A text
 * wider than the box is cut at its right edge minus 4 px.
 */
export const AlarmArea: Component<AlarmAreaProps> = (props) => {
  const box = (): Box => (props.area === "phys" ? PHYS_BOX : TECH_BOX);
  const clipId = (): string => `alarm-cut-${props.area}`;
  const textX = (): number =>
    props.area === "tech"
      ? TECH_TEXT_X
      : props.view.look === "box"
        ? PHYS_TEXT_X
        : PHYS_STATUS_TEXT_X;
  const cut = (): Box => boxOf(box().left, box().top, alarmTextCutOf(box()), box().bottom);
  return (
    <g
      data-testid={`${props.area}-alarm-area`}
      data-look={props.view.look}
      data-level={props.view.level}
    >
      <clipPath id={clipId()}>
        <rect
          x={cut().left}
          y={cut().top}
          width={cut().right - cut().left + 1}
          height={cut().bottom - cut().top + 1}
          data-testid={`${props.area}-alarm-cut`}
        />
      </clipPath>
      <Show when={props.view.look === "box"}>
        <BoxRect
          box={box()}
          fill={fillOf(props.area, props.view.level, props.colours)}
          testId={`${props.area}-alarm-box`}
        />
      </Show>
      <ScreenText
        typeClass="topMessage"
        x={textX()}
        y={baselineOf(TOP_MESSAGE_CAP_TOP, "topMessage")}
        fill={props.view.look === "box" ? props.colours.alarmText : props.colours.text}
        clipId={clipId()}
        testId={`${props.area}-alarm-text`}
      >
        {props.view.text}
      </ScreenText>
    </g>
  );
};

/** Props of {@link TopRow}. */
export interface TopRowProps {
  readonly view: TopRowView;
  readonly colours: PaletteColours;
}

/**
 * The top row (D3-SCR-007, D3-SCR-021 to D3-SCR-029): the category, the paced symbol, the date and
 * time, the alarm status symbol, the two alarm areas, the battery, and the 2 px separator below. No
 * network symbol, patient name, bed number, recorder or charging symbol (D3-SCR-029).
 */
export const TopRow: Component<TopRowProps> = (props) => (
  <g data-testid="top-row">
    <BoxRect box={TOP_SEPARATOR} fill={props.colours.separator} testId="top-separator" />
    <ScreenText
      typeClass="topLabel"
      x={CATEGORY_CENTRE_X}
      y={baselineOf(CATEGORY_CAP_TOP, "topLabel")}
      fill={props.colours.text}
      anchor="middle"
      testId="category"
    >
      {props.view.category}
    </ScreenText>
    <Show when={props.view.paced}>
      <PacedSymbol colours={props.colours} />
    </Show>
    <ScreenText
      typeClass="dateTime"
      x={DATE_TIME_X}
      y={baselineOf(DATE_TIME_CAP_TOP, "dateTime")}
      fill={props.colours.text}
      testId="date-time"
    >
      {props.view.dateTime}
    </ScreenText>
    <Show when={props.view.alarmSymbol}>
      {(kind) => <AlarmStatusSymbol kind={kind()} colours={props.colours} />}
    </Show>
    <Show when={props.view.phys}>
      {(view) => <AlarmArea area="phys" view={view()} colours={props.colours} />}
    </Show>
    <Show when={props.view.tech}>
      {(view) => <AlarmArea area="tech" view={view()} colours={props.colours} />}
    </Show>
    <BatterySymbol symbol={props.view.battery} colours={props.colours} />
  </g>
);
