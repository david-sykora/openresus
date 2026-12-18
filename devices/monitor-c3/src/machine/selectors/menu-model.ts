import type { ListMenuItem } from "../../menus/area-hooks.js";
import type { ContextRow } from "../../menus/context-menu.js";
import type { FieldId } from "../../menus/field-order.js";
import type { SoftkeyMenuEntry, SoftkeySlot } from "../../menus/softkey-menu.js";
import type { MachineSnapshot } from "../snapshot.js";

/** A field is highlighted and no menu is open (C3-SCR-047). */
export interface HighlightModel {
  readonly kind: "highlight";
  readonly field: FieldId;
}

/** A parameter or curve context menu (C3-SCR-049 to C3-SCR-055); geometry is the view's. */
export interface ContextMenuModel {
  readonly kind: "context";
  readonly field: FieldId;
  readonly rows: readonly ContextRow[];
  readonly highlightedRow: number;
  /** The value index shown in the row in edit; `undefined` while no row is in edit. */
  readonly candidate: number | undefined;
}

/** The main menu with its highlighted item (C3-SCR-061). */
export interface MainMenuModel {
  readonly kind: "main";
  readonly items: readonly ListMenuItem[];
  readonly highlightedItem: number;
}

/**
 * A submenu left of the main menu (C3-SCR-064). The main menu stays visible with its item
 * highlighted, so the model carries its items too.
 */
export interface SubMenuModel {
  readonly kind: "sub";
  /** The items of the main menu, which stays on the screen (C3-OPT-030). */
  readonly items: readonly ListMenuItem[];
  /** The index of the main-menu item whose submenu is open. */
  readonly highlightedItem: number;
  readonly entries: readonly ListMenuItem[];
  readonly highlightedEntry: number;
}

/** A softkey context menu standing above its softkey (C3-SCR-057). */
export interface SoftkeyMenuModel {
  readonly kind: "softkey";
  readonly menuId: string;
  readonly slot: SoftkeySlot;
  /** The entry ids from the top row to the bottom row. */
  readonly entries: readonly string[];
  /** The same entries with their texts and number ranges, for the view. */
  readonly items: readonly SoftkeyMenuEntry[];
  readonly highlightedEntry: number;
  /** The number in edit (CP07); `undefined` while no row is in edit. */
  readonly editing: number | undefined;
}

/** What the view draws for the menu engine: at most one menu or highlight at a time (C3-SCR-073). */
export type MenuModel =
  HighlightModel | ContextMenuModel | MainMenuModel | SubMenuModel | SoftkeyMenuModel;

function listModel(snapshot: MachineSnapshot): MainMenuModel | SubMenuModel | undefined {
  const { ui, hooks } = snapshot.context;
  if (ui.list === undefined) {
    return undefined;
  }
  const item = hooks.mainMenu.at(ui.list.item);
  if (item !== undefined && ui.list.entry !== undefined) {
    return {
      kind: "sub",
      items: hooks.mainMenu,
      highlightedItem: ui.list.item,
      entries: hooks.subMenu(item.id),
      highlightedEntry: ui.list.entry,
    };
  }
  return { kind: "main", items: hooks.mainMenu, highlightedItem: ui.list.item };
}

/**
 * The menu or highlight the screen shows, or `undefined` when none is open.
 *
 * @param snapshot - The state of the machine.
 * @returns The model of the open menu.
 */
export function menuModelOf(snapshot: MachineSnapshot): MenuModel | undefined {
  const { ui } = snapshot.context;
  if (ui.softkeyMenu !== undefined) {
    const { definition, index, editing } = ui.softkeyMenu;
    return {
      kind: "softkey",
      menuId: definition.id,
      slot: definition.slot,
      entries: definition.entries.map((entry) => entry.id),
      items: definition.entries,
      highlightedEntry: index,
      editing,
    };
  }
  if (ui.menu !== undefined) {
    return {
      kind: "context",
      field: ui.menu.field,
      rows: ui.menu.rows,
      highlightedRow: ui.menu.row,
      candidate: ui.menu.candidate,
    };
  }
  const list = listModel(snapshot);
  if (list !== undefined) {
    return list;
  }
  return ui.highlight === undefined ? undefined : { kind: "highlight", field: ui.highlight };
}
