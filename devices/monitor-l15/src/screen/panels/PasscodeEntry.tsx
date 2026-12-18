import { For, Show } from "solid-js";

import { MENU_PANEL, PASSCODE_ENTRY } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";
import { TEXT_STYLES } from "../typography.js";
import { MenuPanel } from "./MenuPanel.js";

import type { Component } from "solid-js";

/** Props of {@link PasscodeEntry}. */
export interface PasscodeEntryProps {
  readonly title: string;
  /** The prompt, centred above the box. */
  readonly prompt: string;
  /** The four digits as entered; a digit not entered yet is an empty string. */
  readonly digits: readonly string[];
  /** Index of the active digit: white on navy. */
  readonly active: number;
  /** The number of digits accepted so far; they show as dots, not as digits (SC-036). */
  readonly accepted?: number;
  /** A message under the box, for example `Incorrect--Try again` (SC-037). */
  readonly message?: string | undefined;
}

/** The left edge of the passcode box, panel-local. */
const BOX_LEFT = (MENU_PANEL.width - PASSCODE_ENTRY.box.width) / 2;

/** The width of one digit cell of the box. */
const CELL = PASSCODE_ENTRY.box.width / PASSCODE_ENTRY.digits;

/** Props of {@link DigitCell}. */
interface DigitCellProps {
  readonly index: number;
  readonly digit: string;
  readonly active: boolean;
  readonly accepted: boolean;
}

/** One digit of the box: the underline, and the digit or, once accepted, a dot. */
const DigitCell: Component<DigitCellProps> = (props) => {
  const { box } = PASSCODE_ENTRY;
  const centre = (): number => BOX_LEFT + props.index * CELL + CELL / 2;
  return (
    <>
      <Show when={props.active}>
        <rect
          x={BOX_LEFT + props.index * CELL}
          y={box.top}
          width={CELL}
          height={box.height}
          fill={MENU_COLOURS.highlight}
          data-testid="passcode-active"
        />
      </Show>
      <rect
        x={BOX_LEFT + props.index * CELL + PASSCODE_ENTRY.underline}
        y={box.top + PASSCODE_ENTRY.underlineTop}
        width={CELL - 2 * PASSCODE_ENTRY.underline}
        height={PASSCODE_ENTRY.underline}
        fill={props.active ? MENU_COLOURS.highlightText : MENU_COLOURS.frame}
        data-testid="passcode-underline"
      />
      <Show
        when={props.accepted}
        fallback={
          <ScreenText
            textClass="passcodeDigit"
            x={centre()}
            y={box.top + PASSCODE_ENTRY.digitBaseline}
            anchor="middle"
            fill={props.active ? MENU_COLOURS.highlightText : MENU_COLOURS.text}
          >
            {props.digit}
          </ScreenText>
        }
      >
        <circle
          cx={centre()}
          cy={box.top + PASSCODE_ENTRY.digitBaseline - TEXT_STYLES.passcodeDigit.heightPx / 2}
          r={PASSCODE_ENTRY.dotRadius}
          fill={MENU_COLOURS.text}
          data-testid="passcode-dot"
        />
      </Show>
    </>
  );
};

/**
 * The passcode entry (L15-SCR-126): the prompt and a white box of 120 x 49 px
 * centred under it with four underlined digits; the active digit is white on
 * navy. Accepted digits are dots; a message can show under the box.
 */
export const PasscodeEntry: Component<PasscodeEntryProps> = (props) => {
  const { box } = PASSCODE_ENTRY;
  return (
    <MenuPanel title={props.title}>
      <ScreenText
        textClass="panelLine"
        x={MENU_PANEL.width / 2}
        y={PASSCODE_ENTRY.promptBaseline}
        anchor="middle"
        fill={MENU_COLOURS.highlightText}
      >
        {props.prompt}
      </ScreenText>
      <rect
        x={BOX_LEFT}
        y={box.top}
        width={box.width}
        height={box.height}
        fill={MENU_COLOURS.selectedRow}
        data-testid="passcode-box"
      />
      <For each={props.digits}>
        {(digit, index) => (
          <DigitCell
            index={index()}
            digit={digit}
            active={index() === props.active}
            accepted={index() < (props.accepted ?? 0)}
          />
        )}
      </For>
      <Show when={props.message}>
        {(message) => (
          <ScreenText
            textClass="panelLine"
            x={MENU_PANEL.width / 2}
            y={PASSCODE_ENTRY.messageBaseline}
            anchor="middle"
            fill={MENU_COLOURS.text}
          >
            {message()}
          </ScreenText>
        )}
      </Show>
    </MenuPanel>
  );
};
