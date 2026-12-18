import { For, Show } from "solid-js";

import fonts from "./fonts.module.css";
import {
  PATIENT_BOX,
  PATIENT_LINES,
  PERSON_ICON,
  TIME_BOX,
  TIME_TEXT,
  OUTLINE_PX,
} from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, FocusOutline, PersonIcon } from "./Symbols.js";
import { SCREEN_THEME } from "./theme.js";
import { colonShownAt, timeOfDay } from "./time-of-day.js";
import { TYPE_CLASSES, baselineOf } from "./typography.js";

import type { Component } from "solid-js";

/** Props of {@link InformationArea}. */
export interface InformationAreaProps {
  /** The four lines of the patient box; the empty ones are not drawn (B8-SCR-022). */
  readonly patientLines: readonly string[];
  /** The session clock in ms; the colon of the time box follows it (B8-SCR-024). */
  readonly clockMs: number;
  /** The local time in ms, whose time of day the time box shows (B8-SCR-023). */
  readonly localTimeMs: number;
  /** Which box has the focus outline (B8-SCR-026, B8-SCR-079). */
  readonly focusedBox: "patient" | "time" | undefined;
}

/**
 * The information area (B8-SCR-021 to B8-SCR-026): the patient box with its person icon and four
 * lines, and the time box with `H:MM` right-aligned. The colon is hidden in the second half of every
 * second but keeps its place, so the digits do not move (B8-SCR-024). Nothing else is drawn here
 * (B8-SCR-025).
 */
export const InformationArea: Component<InformationAreaProps> = (props) => {
  const time = (): ReturnType<typeof timeOfDay> => timeOfDay(props.localTimeMs);
  const colon = (): boolean => colonShownAt(props.clockMs);
  return (
    <g data-testid="information-area">
      <g data-testid="patient-box" data-focused={props.focusedBox === "patient"}>
        <BoxOutline box={PATIENT_BOX} colour={SCREEN_THEME.windowFrame} width={OUTLINE_PX} />
        <PersonIcon box={PERSON_ICON} colour={SCREEN_THEME.infoText} />
        <For each={props.patientLines}>
          {(line, index) => (
            <Show when={line !== ""}>
              <ScreenText
                typeClass="infoText"
                x={PATIENT_LINES.x}
                y={baselineOf(PATIENT_LINES.capTops[index()] ?? 0, "infoText")}
                fill={SCREEN_THEME.infoText}
                testId={`patient-line-${String(index() + 1)}`}
              >
                {line}
              </ScreenText>
            </Show>
          )}
        </For>
        <Show when={props.focusedBox === "patient"}>
          <FocusOutline box={PATIENT_BOX} colour={SCREEN_THEME.focus} />
        </Show>
      </g>
      <g data-testid="time-box" data-focused={props.focusedBox === "time"}>
        <BoxOutline box={TIME_BOX} colour={SCREEN_THEME.windowFrame} width={OUTLINE_PX} />
        <text
          class={fonts["time"]}
          x={TIME_TEXT.right}
          y={baselineOf(TIME_TEXT.capTop, "time")}
          text-anchor="end"
          fill={SCREEN_THEME.infoText}
          data-testid="time-text"
          data-face={TYPE_CLASSES.time.face}
          data-colon={colon() ? "shown" : "hidden"}
        >
          <tspan>{time().hours}</tspan>
          <tspan fill-opacity={colon() ? 1 : 0} data-testid="time-colon">
            :
          </tspan>
          <tspan>{time().minutes}</tspan>
        </text>
        <Show when={props.focusedBox === "time"}>
          <FocusOutline box={TIME_BOX} colour={SCREEN_THEME.focus} />
        </Show>
      </g>
    </g>
  );
};
