import type { Translator } from "@openresus/i18n";

import { FOOTER_EXIT, FOOTER_PREVIOUS } from "../menus/menu-types.js";
import {
  PANEL_BODY,
  controlBoxOf,
  footerBoxOf,
  itemBoxOf,
  listGeometryOf,
} from "../menus/panel-geometry.js";
import { itemOf, isDisabled } from "../menus/panel-reducer.js";
import { plainText } from "../plain-text.js";
import { centredBaselineOf } from "./text-position.js";
import { baselineOf } from "./typography.js";

import type {
  DropDownItem,
  MenuCatalogue,
  MenuDefinition,
  MenuItem,
  MenuLabel,
  MenuView,
  NumericItem,
  PanelEdit,
  PanelState,
} from "../menus/menu-types.js";
import type { Box } from "./layout.js";

/**
 * What the menu panel draws, as plain data built from the panel state, the menu definition and the
 * settings in force (UI-41, D3-SCR-067 to D3-SCR-074): the component only paints it.
 */

/** The kind of a control as it is painted. */
export type PanelControlKind = "button" | "dropdown" | "numeric" | "footer";

/** The control of a field: its box, its value and whether it is in edit. */
export interface FieldControlView {
  readonly box: Box;
  readonly value: string;
  readonly editing: boolean;
  /** The value is a word (`On`, `High`): the chevron is the one of a drop-down control (D3-SCR-069). */
  readonly symbolic: boolean;
}

/** One item or footer button of the panel. */
export interface PanelItemView {
  readonly id: string;
  readonly kind: PanelControlKind;
  readonly box: Box;
  readonly label: string;
  readonly focused: boolean;
  readonly disabled: boolean;
  /** Present for a drop-down or numeric field. */
  readonly control: FieldControlView | undefined;
  /** A field without a label of its own: a cell of a table. */
  readonly bare: boolean;
  /** A chevron is drawn instead of the label (the paging arrows of a table). */
  readonly glyph: "up" | "down" | undefined;
  /** The label is centred in the button (the control row of a table, D3-ALM-217). */
  readonly centred: boolean;
}

/** A text the owner draws in the body: where it stands and its baseline (D3-ALM-185, D3-ALM-217). */
export interface StaticTextView {
  readonly text: string;
  readonly x: number;
  readonly baseline: number;
  /** Where the text stands at `x`. */
  readonly anchor: "start" | "middle";
  /** The width the text may take; a wider one is narrowed to it (UI-34). */
  readonly fit: number | undefined;
  /** The text belongs to the row that has the focus: it is drawn in the focus text (D3-ALM-218). */
  readonly focused: boolean;
}

/** One row of an open drop-down list. */
export interface ListRowView {
  readonly box: Box;
  readonly text: string;
  readonly highlighted: boolean;
}

/** An open drop-down list (D3-SCR-073). */
export interface ListView {
  readonly box: Box;
  readonly rows: readonly ListRowView[];
}

/** The whole panel. */
export interface PanelView {
  readonly menu: string;
  readonly title: string;
  readonly items: readonly PanelItemView[];
  readonly footer: readonly PanelItemView[];
  readonly list: ListView | undefined;
  /** The headings and row names of a table body. */
  readonly statics: readonly StaticTextView[];
  /** The bar of the row that has the focus, drawn behind the texts of the row (D3-ALM-218). */
  readonly focusBar: Box | undefined;
  /** Outlines the owner draws in the body (D3-ALM-217). */
  readonly frames: readonly Box[];
  /** The body, for a menu whose items the owner draws itself. */
  readonly body: Box;
}

/** The text of a label that may depend on the settings in force. */
function labelTextOf(label: MenuLabel, view: MenuView, i18n: Translator): string {
  return plainText(i18n, typeof label === "string" ? label : label(view));
}

/** The control of a numeric field: the value shown while it is in edit, else the value in force (D3-SCR-074). */
function numericControlOf(
  item: NumericItem,
  control: Box,
  edit: PanelEdit | undefined,
  view: MenuView,
  i18n: Translator,
): FieldControlView {
  const shown = edit?.kind === "number" && edit.itemId === item.id ? edit.value : undefined;
  const value = shown ?? item.current(view);
  const key = item.valueKey?.(value, view);
  return {
    box: control,
    value: key === undefined ? String(value) : plainText(i18n, key),
    editing: shown !== undefined,
    symbolic: key !== undefined,
  };
}

/** The control of a drop-down field: the text of the current choice (D3-SCR-069). */
function dropDownControlOf(
  item: DropDownItem,
  control: Box,
  edit: PanelEdit | undefined,
  view: MenuView,
  i18n: Translator,
): FieldControlView {
  const current = item.current(view);
  const choice = item.choices.find((candidate) => candidate.value === current);
  return {
    box: control,
    value: choice === undefined ? String(current) : plainText(i18n, choice.label),
    editing: edit?.kind === "list" && edit.itemId === item.id,
    symbolic: true,
  };
}

/** The control of a field, or `undefined` for a button. */
function fieldControlOf(
  item: MenuItem,
  box: Box,
  edit: PanelEdit | undefined,
  view: MenuView,
  i18n: Translator,
): FieldControlView | undefined {
  const control = item.place?.control ?? controlBoxOf(box);
  if (item.kind === "numeric") {
    return numericControlOf(item, control, edit, view, i18n);
  }
  return item.kind === "dropdown" ? dropDownControlOf(item, control, edit, view, i18n) : undefined;
}

/** The view of one item of the grid. */
function itemViewOf(
  definition: MenuDefinition,
  item: MenuItem,
  panel: PanelState,
  view: MenuView,
  i18n: Translator,
): PanelItemView {
  const box = itemBoxOf(definition, item);
  return {
    id: item.id,
    kind: item.kind === "button" ? "button" : item.kind,
    box,
    label: labelTextOf(item.label, view, i18n),
    focused: panel.focus === item.id,
    disabled: isDisabled(item, view),
    control: fieldControlOf(item, box, panel.edit, view, i18n),
    bare: item.bare === true,
    glyph: item.kind === "button" ? item.glyph : undefined,
    centred: item.kind === "button" && item.centred === true,
  };
}

/** The footer buttons of the menu (D3-SCR-070). */
function footerViewOf(
  definition: MenuDefinition,
  panel: PanelState,
  i18n: Translator,
): readonly PanelItemView[] {
  const ids = definition.footer === "exit" ? [FOOTER_EXIT] : [FOOTER_PREVIOUS, FOOTER_EXIT];
  return ids.flatMap((id) => {
    const box = footerBoxOf(definition.footer, id);
    return box === undefined
      ? []
      : [
          {
            id,
            kind: "footer" as const,
            box,
            label: plainText(
              i18n,
              id === FOOTER_EXIT
                ? "device.monitorD3.menu.common.exit"
                : "device.monitorD3.menu.common.previousMenu",
            ),
            focused: panel.focus === id,
            disabled: false,
            control: undefined,
            bare: false,
            glyph: undefined,
            centred: false,
          },
        ];
  });
}

/** The open drop-down list of a panel, or `undefined` (D3-SCR-073): the highlighted row is drawn like a focused item. */
function listViewOf(
  definition: MenuDefinition,
  panel: PanelState,
  i18n: Translator,
): ListView | undefined {
  const { edit } = panel;
  const item = edit?.kind === "list" ? itemOf(definition, edit.itemId) : undefined;
  if (edit?.kind !== "list" || item?.kind !== "dropdown") {
    return undefined;
  }
  const control = item.place?.control ?? controlBoxOf(itemBoxOf(definition, item));
  const geometry = listGeometryOf(control, item.choices.length);
  const rows = item.choices
    .slice(edit.first, edit.first + geometry.visible)
    .map((choice, offset) => {
      const top = geometry.box.top + offset * geometry.rowHeight;
      return {
        box: {
          left: control.left,
          top,
          right: control.right,
          bottom: top + geometry.rowHeight - 1,
        },
        text: plainText(i18n, choice.label),
        highlighted: edit.first + offset === edit.index,
      };
    });
  return { box: geometry.box, rows };
}

/** The texts the owner draws in the body: the baseline is the cap top's, or the centre of the box; a text of the row that has the focus is marked. */
function staticsOf(
  definition: MenuDefinition,
  view: MenuView,
  page: number,
  focusRow: number | undefined,
  i18n: Translator,
): readonly StaticTextView[] {
  return (definition.statics?.(view, page) ?? []).map((item) => ({
    text: plainText(i18n, item.key),
    x: item.x,
    baseline:
      item.capTop === undefined && item.box !== undefined
        ? centredBaselineOf(item.box, "menuItem")
        : baselineOf(item.capTop ?? 0, "menuItem"),
    anchor: item.anchor ?? "start",
    fit: item.fit,
    focused: item.row !== undefined && item.row === focusRow,
  }));
}

/** The focused item of the page when it lies on a row bar (a cell of a table, D3-ALM-218): its `row` and `place.bar` give the row that is drawn as the focus bar; `undefined` for any other focus. */
function focusedCellOf(
  definition: MenuDefinition,
  panel: PanelState,
  page: number,
): MenuItem | undefined {
  const focused = definition.items.find(
    (item) => item.id === panel.focus && (item.page ?? page) === page,
  );
  return focused?.place?.bar === undefined ? undefined : focused;
}

/**
 * The view of the open panel.
 *
 * @param menus - The menus of the device.
 * @param panel - The panel state.
 * @param view - What the menus read of the device.
 * @param i18n - The translator of the screen language.
 * @returns The view, or `undefined` for a panel whose menu is not in the catalogue.
 */
export function panelViewOf(
  menus: MenuCatalogue,
  panel: PanelState,
  view: MenuView,
  i18n: Translator,
): PanelView | undefined {
  const definition = menus.get(panel.menu);
  if (definition === undefined) {
    return undefined;
  }
  const page = panel.page ?? 0;
  const cell = focusedCellOf(definition, panel, page);
  return {
    menu: panel.menu,
    title: plainText(i18n, definition.titleKey),
    items: definition.items
      .filter((item) => (item.page ?? page) === page)
      .map((item) => itemViewOf(definition, item, panel, view, i18n)),
    statics: staticsOf(definition, view, page, cell?.row, i18n),
    focusBar: cell?.place?.bar,
    frames: definition.frames ?? [],
    footer: footerViewOf(definition, panel, i18n),
    list: listViewOf(definition, panel, i18n),
    body: PANEL_BODY,
  };
}
