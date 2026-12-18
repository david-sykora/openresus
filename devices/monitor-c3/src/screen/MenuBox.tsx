import { For, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  MENU_ROW_CAP_TOP,
  MENU_ROW_HEIGHT,
  MENU_ROW_PITCH,
  MENU_SYMBOL_RIGHT_INSET,
  MENU_SYMBOL_TOP,
} from "./menu-layout.js";
import { ScreenText } from "./ScreenText.js";
import { JOG_SYMBOL_SIDE_PX, JogSymbol } from "./symbols/MenuSymbols.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { PixelRect } from "./geometry.js";
import type { MenuRowView, RowState } from "./menu-rows.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** Props of {@link MenuBox}. */
export interface MenuBoxProps {
  /** The frame, 24 x n + 1 px high (C3-SCR-050). */
  readonly box: PixelRect;
  readonly rows: readonly MenuRowView[];
  readonly palette: PaletteName;
  /** Marks the menu for tests and assistive technology. */
  readonly testId: string;
}

interface RowColours {
  readonly fill: string;
  readonly text: string;
}

/** The fill and text colour of a row by state (C3-SCR-055, C3-SCR-101). */
function coloursOf(theme: ScreenPalette, state: RowState, greyed: boolean): RowColours {
  const base =
    state === "edit"
      ? { fill: theme.menuEdit, text: theme.menuEditText }
      : state === "highlight"
        ? { fill: theme.menuHighlight, text: theme.menuHighlightText }
        : { fill: theme.menuRow, text: theme.menuText };
  return greyed ? { fill: base.fill, text: theme.menuTextGreyed } : base;
}

/**
 * A menu of rows in a 1 px frame with 1 px dividers (C3-SCR-050, C3-SCR-055): rows 23 px high
 * (pitch 24), text centred in the row, regular, cap 11 px; a row that holds a value carries the
 * jog-dial symbol at its right, filled while the row is in edit (C3-SCR-051).
 */
export const MenuBox: Component<MenuBoxProps> = (props) => {
  const theme = (): ScreenPalette => entryOf(SCREEN_THEME, props.palette);
  return (
    <g data-testid={props.testId}>
      <rect
        x={props.box.x}
        y={props.box.y}
        width={props.box.width}
        height={props.box.height}
        fill={theme().menuFrame}
      />
      <For each={props.rows}>
        {(row, index) => {
          const top = (): number => props.box.y + 1 + index() * MENU_ROW_PITCH;
          const colours = (): RowColours => coloursOf(theme(), row.state, row.greyed);
          return (
            <g data-testid="menu-row" data-state={row.state} data-greyed={row.greyed}>
              <rect
                x={props.box.x + 1}
                y={top()}
                width={props.box.width - 2}
                height={MENU_ROW_HEIGHT}
                fill={colours().fill}
              />
              <ScreenText
                textClass="text"
                anchor="middle"
                x={props.box.x + props.box.width / 2}
                y={baselineOf(top() + MENU_ROW_CAP_TOP, "text")}
                fill={colours().text}
              >
                {row.text}
              </ScreenText>
              <Show when={row.symbol}>
                <JogSymbol
                  x={props.box.x + props.box.width - MENU_SYMBOL_RIGHT_INSET - JOG_SYMBOL_SIDE_PX}
                  y={top() + MENU_SYMBOL_TOP}
                  colour={colours().text}
                  cutout={colours().fill}
                  filled={row.state === "edit"}
                />
              </Show>
            </g>
          );
        }}
      </For>
    </g>
  );
};
