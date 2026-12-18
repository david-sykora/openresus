import { For, Show } from "solid-js";

import { widthOf } from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, BoxRect } from "./Shapes.js";
import { centredBaselineOf } from "./text-position.js";

import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { PanelItemView, PanelView, StaticTextView } from "./panel-view.js";
import type { Component } from "solid-js";

/** The clearance in px between the text of a cell and the edges of its box; a wider text is narrowed to fit (UI-34). */
const CELL_TEXT_CLEARANCE = 4;

/** The outline of a focused cell in px (D3-ALM-218), and of a cell in edit (D3-SCR-074). */
const FOCUS_OUTLINE_PX = 1;
const EDIT_OUTLINE_PX = 2;

/** Props of the parts of a table. */
export interface TablePartsProps {
  readonly view: PanelView;
  readonly colours: PaletteColours;
}

/** Props of {@link TableCell}. */
export interface TableCellProps {
  readonly item: PanelItemView;
  readonly colours: PaletteColours;
  /** The row of the cell has the focus: its text is drawn in the focus text on the row bar (D3-ALM-218). */
  readonly rowFocused: boolean;
}

/**
 * A cell of the `Para. Alarm` table (D3-ALM-188, D3-ALM-218): plain text centred in its box with
 * no drop-down box and no chevrons. The focused cell has a 1 px outline in `menuFocusText`; a
 * numeric cell in edit has the edit look of D3-SCR-074 (`menuEditFill`, `menuEditText`, a 2 px
 * outline in `menuFocusFill`); every text of the focused row is in `menuFocusText`, a greyed one
 * in `menuDisabledText` otherwise.
 */
export const TableCell: Component<TableCellProps> = (props) => {
  const control = (): Box => props.item.control?.box ?? props.item.box;
  const editing = (): boolean =>
    props.item.control?.editing === true && props.item.kind === "numeric";
  const textColour = (): string => {
    if (editing()) {
      return props.colours.menuEditText;
    }
    if (props.rowFocused) {
      return props.colours.menuFocusText;
    }
    return props.item.disabled ? props.colours.menuDisabledText : props.colours.menuText;
  };
  return (
    <g
      data-testid={`menu-item-${props.item.id}`}
      data-focused={props.item.focused ? "true" : "false"}
      data-disabled={props.item.disabled ? "true" : "false"}
      data-editing={props.item.control?.editing === true ? "true" : "false"}
    >
      <Show when={editing()}>
        <BoxRect box={control()} fill={props.colours.menuEditFill} testId="menu-control-fill" />
      </Show>
      <Show when={editing() || props.item.focused}>
        <BoxOutline
          box={control()}
          colour={editing() ? props.colours.menuFocusFill : props.colours.menuFocusText}
          widthPx={editing() ? EDIT_OUTLINE_PX : FOCUS_OUTLINE_PX}
          testId="menu-control-edge"
        />
      </Show>
      <ScreenText
        typeClass="menuItem"
        x={control().left + widthOf(control()) / 2}
        y={centredBaselineOf(control(), "menuItem")}
        fill={textColour()}
        anchor="middle"
        fitWidth={widthOf(control()) - CELL_TEXT_CLEARANCE}
        testId="menu-control-value"
      >
        {props.item.control?.value ?? ""}
      </ScreenText>
    </g>
  );
};

/** The bar of the row that has the focus and the outlines the owner draws, behind the texts of the body (D3-ALM-217, D3-ALM-218). */
export const TableBackdrop: Component<TablePartsProps> = (props) => (
  <>
    <Show when={props.view.focusBar}>
      {(bar) => <BoxRect box={bar()} fill={props.colours.menuFocusFill} testId="menu-row-bar" />}
    </Show>
    <For each={props.view.frames}>
      {(frame) => (
        <BoxOutline
          box={frame}
          colour={props.colours.menuItemEdge}
          widthPx={FOCUS_OUTLINE_PX}
          testId="menu-frame-outline"
        />
      )}
    </For>
  </>
);

/** Props of {@link StaticTexts}. */
export interface StaticTextsProps {
  readonly statics: readonly StaticTextView[];
  readonly colours: PaletteColours;
}

/** The headings and row names of a body: `menuText`, or `menuFocusText` for a text of the row that has the focus (D3-ALM-218). */
export const StaticTexts: Component<StaticTextsProps> = (props) => (
  <For each={props.statics}>
    {(item) => (
      <ScreenText
        typeClass="menuItem"
        x={item.x}
        y={item.baseline}
        fill={item.focused ? props.colours.menuFocusText : props.colours.menuText}
        anchor={item.anchor}
        {...(item.fit === undefined ? {} : { fitWidth: item.fit })}
        testId="menu-static"
      >
        {item.text}
      </ScreenText>
    )}
  </For>
);
