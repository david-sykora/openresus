import { For, Match, Show, Switch } from "solid-js";

import {
  CHEVRON_BOX_WIDTH,
  FIELD_LABEL_INSET,
  BUTTON_LABEL_INSET,
  FOOTER_RULE,
  FOOTER_WHITE_LINE,
  PANEL_BOX,
  TITLE_BAR,
  TITLE_CENTRE_X,
} from "../menus/panel-geometry.js";
import { boxOf, widthOf } from "./layout.js";
import { ScreenText } from "./ScreenText.js";
import { BoxOutline, BoxRect } from "./Shapes.js";
import { StaticTexts, TableBackdrop, TableCell } from "./TableParts.js";
import { centredBaselineOf } from "./text-position.js";
import { SCREEN_THEME } from "./theme.js";
import { baselineOf } from "./typography.js";

import type { Box } from "./layout.js";
import type { PaletteColours } from "./palette.js";
import type { ListRowView, PanelItemView, PanelView } from "./panel-view.js";
import type { Component } from "solid-js";

/** Clearance in px between a field label and its control; a wider label is narrowed to fit (UI-34, OQ-2426). */
const LABEL_CONTROL_GAP = 3;

/** Props of {@link MenuPanel}. */
export interface MenuPanelProps {
  readonly view: PanelView;
  readonly colours: PaletteColours;
}

/** The look of a control: its fill, its text, its outline and the outline width (D3-SCR-069, D3-SCR-071, D3-SCR-074). */
interface ControlLook {
  readonly fill: string | undefined;
  readonly text: string;
  readonly edge: string;
  readonly edgePx: number;
}

/** The look of a button or a field control: normal, disabled, focused, or a numeric field in edit. */
function lookOf(item: PanelItemView, colours: PaletteColours): ControlLook {
  if (item.control?.editing === true && item.kind === "numeric") {
    return {
      fill: colours.menuEditFill,
      text: colours.menuEditText,
      edge: colours.menuFocusFill,
      edgePx: 2,
    };
  }
  if (item.focused) {
    return {
      fill: colours.menuFocusFill,
      text: colours.menuFocusText,
      edge: colours.menuFocusEdge,
      edgePx: 2,
    };
  }
  return {
    fill: undefined,
    text: item.disabled ? colours.menuDisabledText : colours.menuText,
    edge: colours.menuItemEdge,
    edgePx: 1,
  };
}

/** Props of {@link Chevron}. */
interface ChevronProps {
  readonly box: Box;
  readonly direction: "up" | "down";
  readonly fill: string;
}

/** Props of the parts that draw one item. */
interface ItemProps {
  readonly item: PanelItemView;
  readonly colours: PaletteColours;
}

/** Props of {@link ControlFrame}. */
interface ControlFrameProps {
  readonly box: Box;
  readonly look: ControlLook;
  readonly testId: string;
}

/** Props of {@link ListRow}. */
interface ListRowProps {
  readonly row: ListRowView;
  readonly colours: PaletteColours;
}

/** Props of {@link FieldChevrons}. */
interface FieldChevronsProps {
  readonly control: Box;
  readonly numeric: boolean;
  readonly fill: string;
}

/** A small triangle for a chevron: `up` or `down`, centred in a box. */
const Chevron: Component<ChevronProps> = (props) => {
  const centreX = (): number => props.box.left + widthOf(props.box) / 2;
  const centreY = (): number => (props.box.top + props.box.bottom + 1) / 2;
  const sign = (): number => (props.direction === "down" ? 1 : -1);
  return (
    <polygon
      points={`${String(centreX() - 4)},${String(centreY() - sign() * 2)} ${String(centreX() + 4)},${String(centreY() - sign() * 2)} ${String(centreX())},${String(centreY() + sign() * 2)}`}
      fill={props.fill}
      data-testid="chevron"
      data-direction={props.direction}
    />
  );
};

/** The frame of a control: its fill and its outline. */
const ControlFrame: Component<ControlFrameProps> = (props) => (
  <>
    <Show when={props.look.fill}>
      {(fill) => <BoxRect box={props.box} fill={fill()} testId={`${props.testId}-fill`} />}
    </Show>
    <BoxOutline
      box={props.box}
      colour={props.look.edge}
      widthPx={props.look.edgePx}
      testId={`${props.testId}-edge`}
    />
  </>
);

/** A button of the grid or the footer (D3-SCR-069): the label at item left + 11, or centred in a footer button and in a button of a table's control row (D3-ALM-217). */
const ButtonView: Component<ItemProps> = (props) => {
  const look = (): ControlLook => lookOf(props.item, props.colours);
  const footer = (): boolean => props.item.kind === "footer" || props.item.centred;
  return (
    <g
      data-testid={`menu-item-${props.item.id}`}
      data-focused={props.item.focused ? "true" : "false"}
      data-disabled={props.item.disabled ? "true" : "false"}
    >
      <ControlFrame box={props.item.box} look={look()} testId="menu-item" />
      <Show
        when={props.item.glyph}
        fallback={
          <ScreenText
            typeClass="menuItem"
            x={
              footer()
                ? props.item.box.left + widthOf(props.item.box) / 2
                : props.item.box.left + BUTTON_LABEL_INSET
            }
            y={centredBaselineOf(props.item.box, "menuItem")}
            fill={look().text}
            anchor={footer() ? "middle" : "start"}
            testId="menu-item-label"
          >
            {props.item.label}
          </ScreenText>
        }
      >
        {(direction) => <Chevron box={props.item.box} direction={direction()} fill={look().text} />}
      </Show>
    </g>
  );
};

/** The chevrons at the right of a control: one down chevron in a drop-down, an up and a down chevron stacked in a numeric field (D3-SCR-069). */
const FieldChevrons: Component<FieldChevronsProps> = (props) => {
  const left = (): number => props.control.right - CHEVRON_BOX_WIDTH + 1;
  const half = (): number => Math.floor((props.control.bottom - props.control.top + 1) / 2);
  return (
    <Show
      when={props.numeric}
      fallback={
        <Chevron
          box={boxOf(left(), props.control.top, props.control.right, props.control.bottom)}
          direction="down"
          fill={props.fill}
        />
      }
    >
      <Chevron
        box={boxOf(left(), props.control.top, props.control.right, props.control.top + half() - 1)}
        direction="up"
        fill={props.fill}
      />
      <Chevron
        box={boxOf(left(), props.control.top + half(), props.control.right, props.control.bottom)}
        direction="down"
        fill={props.fill}
      />
    </Show>
  );
};

/** A field of the grid (D3-SCR-069): its label at column left + 6 and its control on the right with the value and the chevrons. */
const FieldView: Component<ItemProps> = (props) => {
  const look = (): ControlLook => lookOf(props.item, props.colours);
  const control = (): Box => props.item.control?.box ?? props.item.box;
  return (
    <g
      data-testid={`menu-item-${props.item.id}`}
      data-focused={props.item.focused ? "true" : "false"}
      data-editing={props.item.control?.editing === true ? "true" : "false"}
    >
      <ScreenText
        typeClass="menuItem"
        x={props.item.box.left + FIELD_LABEL_INSET}
        y={centredBaselineOf(props.item.box, "menuItem")}
        fill={props.item.disabled ? props.colours.menuDisabledText : props.colours.menuText}
        fitWidth={control().left - props.item.box.left - FIELD_LABEL_INSET - LABEL_CONTROL_GAP}
        testId="menu-item-label"
      >
        {props.item.label}
      </ScreenText>
      <ControlFrame box={control()} look={look()} testId="menu-control" />
      <ScreenText
        typeClass="menuItem"
        x={control().left + FIELD_LABEL_INSET}
        y={centredBaselineOf(control(), "menuItem")}
        fill={look().text}
        testId="menu-control-value"
      >
        {props.item.control?.value ?? ""}
      </ScreenText>
      <FieldChevrons
        control={control()}
        numeric={props.item.kind === "numeric" && props.item.control?.symbolic !== true}
        fill={look().text}
      />
    </g>
  );
};

/** A row of an open list (D3-SCR-073): `listFill` with `listText`, the highlighted row like a focused item. */
const ListRow: Component<ListRowProps> = (props) => (
  <g data-testid="menu-list-row" data-highlighted={props.row.highlighted ? "true" : "false"}>
    <BoxRect
      box={props.row.box}
      fill={props.row.highlighted ? props.colours.menuFocusFill : props.colours.listFill}
      testId="menu-list-fill"
    />
    <Show when={props.row.highlighted}>
      <BoxOutline
        box={props.row.box}
        colour={props.colours.menuFocusEdge}
        widthPx={2}
        testId="menu-list-edge"
      />
    </Show>
    <ScreenText
      typeClass="menuItem"
      x={props.row.box.left + FIELD_LABEL_INSET}
      y={centredBaselineOf(props.row.box, "menuItem")}
      fill={props.row.highlighted ? props.colours.menuFocusText : props.colours.listText}
      testId="menu-list-text"
    >
      {props.row.text}
    </ScreenText>
  </g>
);

/**
 * The menu panel (D3-SCR-067 to D3-SCR-074): the frame with its title bar and body, the items of the
 * grid by kind, the footer and an open drop-down list. It paints the view of the panel reducer's
 * state and holds no logic (UI-41); the tokens are the same in both palettes (D3-SCR-087).
 */
export const MenuPanel: Component<MenuPanelProps> = (props) => (
  <g data-testid="menu-panel" data-menu={props.view.menu}>
    <BoxRect box={PANEL_BOX} fill={props.colours.menuFrame} testId="menu-frame" />
    <BoxRect box={TITLE_BAR} fill={props.colours.menuTitleFill} testId="menu-title-bar" />
    <BoxRect box={props.view.body} fill={props.colours.menuBody} testId="menu-body" />
    <ScreenText
      typeClass="menuTitle"
      x={TITLE_CENTRE_X}
      y={baselineOf(TITLE_BAR.top + 11, "menuTitle")}
      fill={props.colours.menuTitleText}
      anchor="middle"
      testId="menu-title"
    >
      {props.view.title}
    </ScreenText>
    <BoxRect box={FOOTER_RULE} fill={props.colours.menuRule} testId="menu-rule" />
    <BoxRect box={FOOTER_WHITE_LINE} fill={SCREEN_THEME.menuWhiteLine} testId="menu-rule-white" />
    <TableBackdrop view={props.view} colours={props.colours} />
    <StaticTexts statics={props.view.statics} colours={props.colours} />
    <For each={props.view.items}>
      {(item) => (
        <Switch fallback={<FieldView item={item} colours={props.colours} />}>
          <Match when={item.kind === "button"}>
            <ButtonView item={item} colours={props.colours} />
          </Match>
          <Match when={item.bare}>
            <TableCell
              item={item}
              colours={props.colours}
              rowFocused={props.view.focusBar?.top === item.box.top}
            />
          </Match>
        </Switch>
      )}
    </For>
    <For each={props.view.footer}>
      {(item) => <ButtonView item={item} colours={props.colours} />}
    </For>
    <Show when={props.view.list}>
      {(list) => (
        <g data-testid="menu-list">
          <For each={list().rows}>{(row) => <ListRow row={row} colours={props.colours} />}</For>
        </g>
      )}
    </Show>
  </g>
);
