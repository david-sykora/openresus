import { Show } from "solid-js";

import { entryOf } from "../lookup.js";
import { MESSAGE_BAND, MESSAGE_TOP_LINE, SCREEN_WIDTH } from "./geometry.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { LineStyle } from "../messages/message-keys.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** The texts left and right of the main text (C3-SCR-037). */
export interface SideTexts {
  readonly left: string;
  readonly right: string;
}

/** Props of {@link MessageLine}. */
export interface MessageLineProps {
  /** The main text, bold and centred. */
  readonly text: string;
  /** Questions are `messageQuestion*`, information and entries `messageInfo*` (C3-SCR-038). */
  readonly style: LineStyle;
  readonly palette: PaletteName;
  /** The variant with a text left at x 8 and one right-aligned to x 623 (C3-SCR-037). */
  readonly sideTexts?: SideTexts;
}

/** Main text: capitals at y 423..437 centred on x 320; side texts at x 8 and x 623 (C3-SCR-037). */
const TEXT = {
  centreX: SCREEN_WIDTH / 2,
  capTop: 423,
  leftX: 8,
  rightX: 624,
  sideCapTop: 425,
} as const;

/**
 * The message line (C3-SCR-036 to C3-SCR-039, C3-MSG-002): the band y 407..454 under its 1 px line
 * at y 406, full width, drawn only while the line has content. The text is bold with 15 px capitals.
 */
export const MessageLine: Component<MessageLineProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  const fill = (): string =>
    props.style === "question" ? theme().messageQuestionFill : theme().messageInfoFill;
  const text = (): string =>
    props.style === "question" ? theme().messageQuestionText : theme().messageInfoText;
  return (
    <g data-testid="message-line" data-style={props.style}>
      <rect
        x={MESSAGE_TOP_LINE.x}
        y={MESSAGE_TOP_LINE.y}
        width={MESSAGE_TOP_LINE.width}
        height={MESSAGE_TOP_LINE.height}
        fill={theme().separator}
      />
      <rect
        x={MESSAGE_BAND.x}
        y={MESSAGE_BAND.y}
        width={MESSAGE_BAND.width}
        height={MESSAGE_BAND.height}
        fill={fill()}
      />
      <ScreenText
        textClass="message"
        anchor="middle"
        x={TEXT.centreX}
        y={baselineOf(TEXT.capTop, "message")}
        fill={text()}
      >
        {props.text}
      </ScreenText>
      <Show when={props.sideTexts}>
        {(sides) => (
          <>
            <ScreenText
              textClass="text"
              x={TEXT.leftX}
              y={baselineOf(TEXT.sideCapTop, "text")}
              fill={text()}
            >
              {sides().left}
            </ScreenText>
            <ScreenText
              textClass="text"
              anchor="end"
              x={TEXT.rightX}
              y={baselineOf(TEXT.sideCapTop, "text")}
              fill={text()}
            >
              {sides().right}
            </ScreenText>
          </>
        )}
      </Show>
    </g>
  );
};
