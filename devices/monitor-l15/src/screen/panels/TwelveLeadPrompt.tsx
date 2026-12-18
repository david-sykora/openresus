import { MENU_PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";
import { PROMPT_LAYOUT, valueCellWidth } from "../twelve-lead-prompt.js";
import { MenuPanel } from "./MenuPanel.js";

import type { Component } from "solid-js";

/** Props of {@link TwelveLeadPrompt}. */
export interface TwelveLeadPromptProps {
  /** The title in the title bar, for example `12-Lead / Age`. */
  readonly title: string;
  /** The centred line of the first row. */
  readonly line: string;
  /** The text of the value cell. */
  readonly value: string;
  /** The footer of the last row. */
  readonly footer: string;
  /** Opacity 0 to 1 while the prompt fades (UI14). */
  readonly opacity: number;
}

/**
 * The 12-lead age and sex prompt (SC-150, SC-151, OQ-370): the menu panel with a centred line in
 * the first row, a white value strip over the second row with the navy value cell centred in it,
 * and the footer centred in the last row.
 */
export const TwelveLeadPrompt: Component<TwelveLeadPromptProps> = (props) => {
  const cellWidth = (): number => valueCellWidth(props.value);
  const cellX = (): number => PROMPT_LAYOUT.strip.x + (PROMPT_LAYOUT.strip.width - cellWidth()) / 2;
  return (
    <g opacity={props.opacity} data-testid="twelve-lead-prompt">
      <MenuPanel title={props.title}>
        <ScreenText
          textClass="menuItem"
          x={MENU_PANEL.width / 2}
          y={PROMPT_LAYOUT.lineBaseline}
          anchor="middle"
          fill={MENU_COLOURS.text}
        >
          {props.line}
        </ScreenText>
        <rect
          x={PROMPT_LAYOUT.strip.x}
          y={PROMPT_LAYOUT.strip.y}
          width={PROMPT_LAYOUT.strip.width}
          height={PROMPT_LAYOUT.strip.height}
          fill={MENU_COLOURS.selectedRow}
          data-testid="prompt-strip"
        />
        <rect
          x={cellX()}
          y={PROMPT_LAYOUT.strip.y + PROMPT_LAYOUT.cellInset}
          width={cellWidth()}
          height={PROMPT_LAYOUT.strip.height - 2 * PROMPT_LAYOUT.cellInset}
          fill={MENU_COLOURS.highlight}
          data-testid="prompt-cell"
        />
        <ScreenText
          textClass="menuItem"
          x={PROMPT_LAYOUT.strip.x + PROMPT_LAYOUT.strip.width / 2}
          y={PROMPT_LAYOUT.valueBaseline}
          anchor="middle"
          fill={MENU_COLOURS.highlightText}
          testId="prompt-value"
        >
          {props.value}
        </ScreenText>
        <ScreenText
          textClass="menuItem"
          x={MENU_PANEL.width / 2}
          y={PROMPT_LAYOUT.footerBaseline}
          anchor="middle"
          fill={MENU_COLOURS.text}
        >
          {props.footer}
        </ScreenText>
      </MenuPanel>
    </g>
  );
};
