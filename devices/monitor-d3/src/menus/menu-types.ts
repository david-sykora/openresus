import type { TranslationKey } from "@openresus/i18n";

import type { TargetView } from "../input/focus-target.js";
import type { MenuId, MonitorD3Event } from "../machine/events.js";
import type { Box } from "../screen/layout.js";

export type { MenuId } from "../machine/events.js";

/** What a menu definition reads of the device: the mode, the settings in force and the profile. */
export type MenuView = TargetView;

/** The two columns of the item grid (D3-SCR-068): 0 is the left, 1 the right one. */
export type MenuColumn = 0 | 1 | 2 | 3 | 4;

/** The ids of the two footer buttons (D3-SCR-070). */
export const FOOTER_PREVIOUS = "previous";
export const FOOTER_EXIT = "exit";

/** What a button does when it runs: the events it raises and whether the panel closes after it. */
export interface MenuRun {
  readonly events: readonly MonitorD3Event[];
  readonly then: "stay" | "close";
}

/** A button that opens a submenu (D3-SCR-072). */
export interface SubmenuAction {
  readonly type: "submenu";
  readonly menu: MenuId;
}

/** A button that runs a function of its owner (D3-SCR-072). */
export interface RunAction {
  readonly type: "run";
  readonly run: (view: MenuView) => MenuRun;
}

/** A button that turns the page of a table body one step back or forward, without wrap (D3-ALM-187). */
export interface PageAction {
  readonly type: "page";
  readonly delta: -1 | 1;
}

/** The function of a button (D3-SCR-072): open a submenu, turn a page, or run a function of its owner. */
export type MenuAction = SubmenuAction | RunAction | PageAction;

/** Where an item the owner places itself lies: its box and, for a field, its control (D3-SCR-068: a table is laid out by its owner). */
export interface ItemPlace {
  readonly box: Box;
  readonly control?: Box;
  /** The bar of the row the item lies on: it is filled while the item has the focus (a cell of a table, D3-ALM-218). */
  readonly bar?: Box;
}

/** A text that may depend on the settings in force (`High Contrast` reads `Full Color` in the other palette). */
export type MenuLabel = TranslationKey | ((view: MenuView) => TranslationKey);

/** What every item has (D3-SCR-069). */
export interface MenuItemBase {
  /** Unique within the menu; it is also the id of the focus target. */
  readonly id: string;
  readonly column: MenuColumn;
  /** The row in the column, from 0. */
  readonly row: number;
  readonly label: MenuLabel;
  /** A disabled item is skipped by the focus and a press on it does nothing (D3-SCR-069). */
  readonly disabled?: (view: MenuView) => boolean;
  /** The page of a table body that shows the item; an item without one shows on every page. */
  readonly page?: number;
  /** The owner places the item instead of the grid (a cell of a table). */
  readonly place?: ItemPlace;
  /** A field without a label of its own: a cell of a table. */
  readonly bare?: boolean;
  /** A control marked "notice" shows the Not Implemented notice and changes nothing (D3-OPT-060 to D3-OPT-062). */
  readonly notice?: boolean;
}

/** A button (D3-SCR-069): a press runs its action. */
export interface ButtonItem extends MenuItemBase {
  readonly kind: "button";
  readonly action: MenuAction;
  /** A chevron instead of the label: the arrows of a table's paging (D3-ALM-185). */
  readonly glyph?: "up" | "down";
  /** The label is centred in the button (the buttons of a table's control row, D3-ALM-217). */
  readonly centred?: boolean;
}

/** A choice of a drop-down field. */
export interface MenuChoice {
  readonly value: string | number;
  readonly label: TranslationKey;
}

/** A drop-down field (D3-SCR-073). */
export interface DropDownItem extends MenuItemBase {
  readonly kind: "dropdown";
  readonly choices: readonly MenuChoice[];
  readonly current: (view: MenuView) => string | number;
  readonly apply: (view: MenuView, value: string | number) => MonitorD3Event;
}

/** The lowest and the highest value a numeric field may take now. */
export interface NumericBounds {
  readonly min: number;
  readonly max: number;
}

/** A numeric field (D3-SCR-074). */
export interface NumericItem extends MenuItemBase {
  readonly kind: "numeric";
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly current: (view: MenuView) => number;
  readonly apply: (view: MenuView, value: number) => MonitorD3Event;
  /** The value applies at each detent instead of at the press (D3-SCR-074, `Brightness`, `Key Volume`). */
  readonly applyAtEachDetent?: boolean;
  /** The range that holds now, narrower than `min` to `max` (the gap of a limit, D3-ALM-190). */
  readonly bounds?: (view: MenuView) => NumericBounds;
  /** The text a value shows instead of its number: `On`, `High`, `---` (a cell of a table). */
  readonly valueKey?: (value: number, view: MenuView) => TranslationKey | undefined;
}

/** An item of a menu. */
export type MenuItem = ButtonItem | DropDownItem | NumericItem;

/** A text the owner draws in the body: a column heading or the name of a row of a table. */
export interface StaticText {
  readonly key: TranslationKey;
  readonly x: number;
  /** The cap top of the text; a text without one is centred in `box`. */
  readonly capTop?: number;
  readonly box?: Box;
  /** Where the text stands at `x`: `start` when absent (a heading of a table is centred on its column, D3-ALM-217). */
  readonly anchor?: "start" | "middle";
  /** The width in px the text may take; a wider text is narrowed to it (UI-34). */
  readonly fit?: number;
  /** The row of the page the text belongs to: it is drawn in the focus text while that row has the focus (D3-ALM-218). */
  readonly row?: number;
}

/** The footer: `Exit` alone, or `Previous Menu` and `Exit` (D3-SCR-070). */
export type MenuFooter = "exit" | "previousExit";

/**
 * A menu as data: the title, the items with their place and kind, the footer and the order of the
 * knob. One panel reducer interprets every definition.
 */
export interface MenuDefinition {
  readonly id: MenuId;
  readonly titleKey: TranslationKey;
  readonly items: readonly MenuItem[];
  readonly footer: MenuFooter;
  /** The pages of a table body; one page when absent (D3-ALM-187). */
  readonly pages?: number;
  /** The texts the owner draws in the body on a page (the headings and the row names of a table). */
  readonly statics?: (view: MenuView, page: number) => readonly StaticText[];
  /** Boxes the owner draws as 1 px outlines in the body (the one `Prev/Next` button of a table, D3-ALM-217). */
  readonly frames?: readonly Box[];
  /** `rows`: row by row, left item first; `columns`: down the left column, then the right one. */
  readonly order: "rows" | "columns";
}

/** The menus of a device by id. */
export type MenuCatalogue = ReadonlyMap<MenuId, MenuDefinition>;

/**
 * Builds a catalogue from definitions.
 *
 * @param definitions - The menus.
 * @returns The catalogue.
 */
export function menuCatalogue(definitions: readonly MenuDefinition[]): MenuCatalogue {
  return new Map(
    definitions.map((definition): [MenuId, MenuDefinition] => [definition.id, definition]),
  );
}

/** An open drop-down list: the highlighted choice and the first row that shows (D3-SCR-073). */
export interface ListEdit {
  readonly kind: "list";
  readonly itemId: string;
  readonly index: number;
  readonly first: number;
}

/** A numeric field in edit: the value shown (D3-SCR-074). */
export interface NumberEdit {
  readonly kind: "number";
  readonly itemId: string;
  readonly value: number;
}

/** An edit that is open in a panel: a drop-down list, or a numeric field (D3-SCR-073, D3-SCR-074). */
export type PanelEdit = ListEdit | NumberEdit;

/** A parent panel that `Previous Menu` returns to, with the item that opened the submenu (D3-SCR-072). */
export interface PanelFrame {
  readonly menu: MenuId;
  readonly focus: string;
}

/** The state of the open panel: its menu, the focused item, an open edit and the parents (D3-SCR-071 to D3-SCR-075). */
export interface PanelState {
  readonly menu: MenuId;
  /** The page of a table body; absent means the first (D3-ALM-187). */
  readonly page?: number;
  readonly focus: string;
  readonly edit: PanelEdit | undefined;
  readonly parents: readonly PanelFrame[];
}
