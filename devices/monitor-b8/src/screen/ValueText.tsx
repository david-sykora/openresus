import { Show } from "solid-js";

import { ScreenText } from "./ScreenText.js";
import { textWidthPx } from "./text-metrics.js";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";
import { ALARM_FILL_PADDING_PX } from "./window-layout.js";

import type { TypeClass } from "./typography.js";
import type { WindowAlarm } from "./windows.js";
import type { Component } from "solid-js";

/** The fill of a window in alarm for each priority (B8-SCR-045). */
export const ALARM_FILL = {
  high: "alarmHighFill",
  medium: "alarmMediumFill",
  low: "alarmLowFill",
} as const satisfies Record<WindowAlarm, keyof typeof SCREEN_THEME>;

/** Props of {@link ValueText}. */
export interface ValueTextProps {
  readonly text: string;
  readonly typeClass: TypeClass;
  /** The `x` at the anchor. */
  readonly x: number;
  readonly anchor: "start" | "middle" | "end";
  /** The first row of the digits. */
  readonly capTop: number;
  readonly colour: string;
  readonly alarm: WindowAlarm | undefined;
  readonly testId: string;
}

/**
 * A value of a window: in the parameter colour with its type class; while the window is in alarm
 * the digits stand in a box of the priority fill that encloses them with 4 px padding, in
 * `alarmWindowText` (B8-SCR-045).
 */
export const ValueText: Component<ValueTextProps> = (props) => {
  const capPx = (): number => TYPE_CLASSES[props.typeClass].capPx;
  const width = (): number => textWidthPx(props.text, props.typeClass);
  const left = (): number => {
    switch (props.anchor) {
      case "start":
        return props.x;
      case "middle":
        return props.x - width() / 2;
      case "end":
        return props.x - width();
    }
  };
  return (
    <>
      <Show when={props.alarm}>
        {(alarm) => (
          <rect
            data-testid={`${props.testId}-alarm-fill`}
            x={left() - ALARM_FILL_PADDING_PX}
            y={props.capTop - ALARM_FILL_PADDING_PX}
            width={width() + 2 * ALARM_FILL_PADDING_PX}
            height={capPx() + 2 * ALARM_FILL_PADDING_PX}
            fill={SCREEN_THEME[ALARM_FILL[alarm()]]}
          />
        )}
      </Show>
      <ScreenText
        typeClass={props.typeClass}
        anchor={props.anchor}
        x={props.x}
        y={baselineOf(props.capTop, props.typeClass)}
        fill={props.alarm === undefined ? props.colour : SCREEN_THEME.alarmWindowText}
        testId={props.testId}
      >
        {props.text}
      </ScreenText>
    </>
  );
};
