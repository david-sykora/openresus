import { For, Show } from "solid-js";

import { entryOf } from "../lookup.js";
import {
  LIST_ROW_HEIGHT,
  LIST_TEXT_CAP_TOP,
  TRIANGLE_LEFT,
  TRIANGLE_SIDE,
  TRIANGLE_TOP,
  listRowTop,
} from "./list-menu-layout.js";
import { ScreenText } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { PixelRect } from "./geometry.js";
import type { PaletteName, ScreenPalette } from "./theme.js";
import type { Component } from "solid-js";

/** One row of the main menu or of a submenu as the screen draws it. */
export interface ListRowView {
  readonly text: string;
  /** The highlighted row is `menuHighlight`; the item of the main menu keeps it while its submenu is open (C3-OPT-038). */
  readonly highlighted: boolean;
}

/** Props of {@link ListMenuBox}. */
export interface ListMenuBoxProps {
  /** The frame, 30 x n + 1 px high (C3-OPT-028). */
  readonly box: PixelRect;
  readonly rows: readonly ListRowView[];
  readonly palette: PaletteName;
  /** The rows of the main menu carry a left-pointing triangle; those of a submenu do not (C3-OPT-027, C3-OPT-030). */
  readonly triangles: boolean;
  /** Marks the menu for tests and assistive technology. */
  readonly testId: string;
}

/**
 * A column of rows of the main menu or a submenu in a 1 px frame with 1 px dividers: rows 29 px
 * high (pitch 30), the text regular with 14 px capitals centred in the row, a triangle of 8 x 8 px
 * left of the text in the main menu (C3-OPT-028, C3-SCR-062, C3-SCR-064, C3-SCR-067).
 */
export const ListMenuBox: Component<ListMenuBoxProps> = (props) => {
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
          const top = (): number => listRowTop(props.box, index());
          return (
            <g data-testid="list-row" data-state={row.highlighted ? "highlight" : "normal"}>
              <rect
                x={props.box.x + 1}
                y={top()}
                width={props.box.width - 2}
                height={LIST_ROW_HEIGHT}
                fill={row.highlighted ? theme().menuHighlight : theme().menuRow}
              />
              <Show when={props.triangles}>
                <polygon
                  data-symbol="menu-triangle"
                  points={`${String(TRIANGLE_LEFT + TRIANGLE_SIDE)},${String(top() + TRIANGLE_TOP)} ${String(TRIANGLE_LEFT)},${String(top() + TRIANGLE_TOP + TRIANGLE_SIDE / 2)} ${String(TRIANGLE_LEFT + TRIANGLE_SIDE)},${String(top() + TRIANGLE_TOP + TRIANGLE_SIDE)}`}
                  fill={theme().menuArrow}
                />
              </Show>
              <ScreenText
                textClass="menuItem"
                anchor="middle"
                x={props.box.x + props.box.width / 2}
                y={baselineOf(top() + LIST_TEXT_CAP_TOP, "menuItem")}
                fill={row.highlighted ? theme().menuHighlightText : theme().menuText}
              >
                {row.text}
              </ScreenText>
            </g>
          );
        }}
      </For>
    </g>
  );
};
