import { For, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import fonts from "./fonts.module.css";
import { SCREEN_THEME } from "./theme.js";
import { TYPE_CLASSES } from "./typography.js";
import { ALARM_FILL } from "./ValueText.js";
import { ALARM_FILL_PADDING_PX } from "./window-layout.js";

import type { LineLayout } from "./window-lines.js";
import type { WindowAlarm } from "./windows.js";
import type { Component } from "solid-js";

/** Props of {@link WindowLine}. */
export interface WindowLineProps {
  readonly layout: LineLayout;
  /** The `y` of the baseline shared by the parts. */
  readonly baseline: number;
  /** The parameter colour of the window. */
  readonly colour: string;
  /** The priority fill of the line while it is in the on phase of its alarm (B8-ALM-093, OQ-1471). */
  readonly alarm: WindowAlarm | undefined;
  readonly testId: string;
}

/**
 * A line of a window with small labels and one large number (`PR 60 /min`, `Fi 0`, `RR 16 /min`,
 * B8-SCR-119): one text with a span per part, each with the class and the left edge of the layout,
 * and a space between the parts so the text content reads as the line. While the line is in alarm
 * the whole group stands in one box of the priority fill with 4 px padding, the text in
 * `alarmWindowText` (B8-SCR-045, B8-ALM-090, OQ-1471).
 */
export const WindowLine: Component<WindowLineProps> = (props) => {
  const capPx = entryOf(TYPE_CLASSES, "valueSecondary").capPx;
  return (
    <>
      <Show when={props.alarm}>
        {(alarm) => (
          <rect
            data-testid={`${props.testId}-alarm-fill`}
            x={props.layout.left - ALARM_FILL_PADDING_PX}
            y={props.baseline - capPx - ALARM_FILL_PADDING_PX}
            width={props.layout.width + 2 * ALARM_FILL_PADDING_PX}
            height={capPx + 2 * ALARM_FILL_PADDING_PX}
            fill={SCREEN_THEME[ALARM_FILL[alarm()]]}
          />
        )}
      </Show>
      <text
        y={props.baseline}
        fill={props.alarm === undefined ? props.colour : SCREEN_THEME.alarmWindowText}
        data-testid={props.testId}
      >
        <For each={props.layout.parts}>
          {(part, index) => (
            <>
              {index() === 0 ? "" : " "}
              <tspan
                class={fonts[part.typeClass]}
                x={part.x}
                data-part={part.role}
                data-face={entryOf(TYPE_CLASSES, part.typeClass).face}
              >
                {part.text}
              </tspan>
            </>
          )}
        </For>
      </text>
    </>
  );
};
