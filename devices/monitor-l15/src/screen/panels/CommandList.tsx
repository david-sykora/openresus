import { For } from "solid-js";

import { COMMAND_LIST, PANEL } from "../panel-layout.js";
import { ScreenText } from "../ScreenText.js";
import { MENU_COLOURS } from "../theme.js";
import { PanelRow } from "./PanelRow.js";

import type { Component } from "solid-js";

/** Props of {@link CommandList}. */
export interface CommandListProps {
  /** The entries in traversal order; an entry that opens a further menu already ends in `...`. */
  readonly items: readonly string[];
  /** Index of the highlighted entry; `undefined` for none. */
  readonly highlighted: number | undefined;
}

interface Slot {
  readonly index: number;
  readonly label: string;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly textX: number;
}

function slotsOf(items: readonly string[]): readonly Slot[] {
  const leftCount = Math.ceil(items.length / 2);
  return items.map((label, index) => {
    const right = index >= leftCount;
    const column = right ? PANEL.rightColumn : PANEL.leftColumn;
    const row = right ? index - leftCount : index;
    return {
      index,
      label,
      x: column.x,
      y: PANEL.rowTop + row * PANEL.rowPitch,
      width: column.width,
      textX: column.x + (right ? COMMAND_LIST.insetRight : COMMAND_LIST.insetLeft),
    };
  });
}

/**
 * A two-column list of commands (L15-SCR-121): fills the left column top to
 * bottom, then the right; text 12 px inside the row (left) or 24 px (right).
 */
export const CommandList: Component<CommandListProps> = (props) => (
  <g data-testid="command-list">
    <For each={slotsOf(props.items)}>
      {(slot) => (
        <>
          <PanelRow
            x={slot.x}
            y={slot.y}
            width={slot.width}
            height={PANEL.rowPitch}
            selected={props.highlighted === slot.index}
          />
          <ScreenText
            textClass="menuItem"
            x={slot.textX}
            y={slot.y + PANEL.rowBaseline}
            fill={MENU_COLOURS.text}
          >
            {slot.label}
          </ScreenText>
        </>
      )}
    </For>
  </g>
);
