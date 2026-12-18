import { takesInput } from "./menu-definition.js";

import type {
  ControlDefinition,
  MenuDefinition,
  SubmenuDefinition,
  TabDefinition,
} from "./menu-definition.js";
import type { PanelState } from "./panel-state.js";

/** What of a state decides the page: the selected submenu tab and tab. */
export type PageSelection = Pick<PanelState, "submenu" | "tab">;

/** The rows of tabs and the controls that a menu shows for a selection (B8-SCR-069, B8-SCR-070). */
export interface PageView {
  /** The first row: submenu tabs; empty in a menu without them. */
  readonly submenus: readonly SubmenuDefinition[];
  /** The row of tabs: the tabs of the selected submenu tab, or of the menu; empty without tabs. */
  readonly tabs: readonly TabDefinition[];
  readonly selectedTab: TabDefinition | undefined;
  /** The controls of the page. */
  readonly controls: readonly ControlDefinition[];
}

/**
 * The page of a menu for a selection: submenu tabs, tabs and the controls of the selected tab, or
 * of the menu itself when it has no tabs.
 *
 * @param menu - The menu.
 * @param selection - The selected submenu tab and tab.
 * @returns The page.
 */
export function pageOf(menu: MenuDefinition, selection: PageSelection): PageView {
  const submenu =
    menu.submenus.length === 0
      ? undefined
      : (menu.submenus.find((entry) => entry.id === selection.submenu) ?? menu.submenus.at(0));
  const tabs = submenu === undefined ? menu.tabs : submenu.tabs;
  if (tabs.length === 0) {
    return { submenus: menu.submenus, tabs, selectedTab: undefined, controls: menu.controls };
  }
  const selectedTab = tabs.find((entry) => entry.id === selection.tab) ?? tabs.at(0);
  return {
    submenus: menu.submenus,
    tabs,
    selectedTab,
    controls: selectedTab?.controls ?? [],
  };
}

/** The number of rows of tabs a menu shows for a selection: 0, 1 or 2 (B8-SCR-069, B8-SCR-070). */
export function tabRowCount(page: PageView): number {
  return (page.submenus.length > 0 ? 1 : 0) + (page.tabs.length > 0 ? 1 : 0);
}

/**
 * The controls the knob visits, in the order of B8-SCR-082: column by column (the left column top
 * to bottom, then the next column); a disabled control is skipped (B8-SCR-075), and so is a text,
 * a scale or a band, which takes no input.
 *
 * @param controls - The controls of a page.
 * @returns The enabled controls in the order of the knob.
 */
export function knobControls(controls: readonly ControlDefinition[]): readonly ControlDefinition[] {
  return controls
    .filter((control) => control.enabled && takesInput(control))
    .toSorted((left, right) => (left.x === right.x ? left.row - right.row : left.x - right.x));
}

/**
 * The selection of a menu that opens at a tab: the first submenu tab and the first tab unless
 * the caller names them.
 *
 * @param menu - The menu.
 * @param wanted - The submenu tab and tab the caller asks for.
 * @returns The submenu tab and tab to select, `undefined` where the menu has none.
 */
export function initialSelection(menu: MenuDefinition, wanted: PageSelection): PageSelection {
  const page = pageOf(menu, wanted);
  const submenu = page.submenus.length === 0 ? undefined : pageSubmenuId(menu, wanted);
  return { submenu, tab: page.selectedTab?.id };
}

function pageSubmenuId(menu: MenuDefinition, wanted: PageSelection): string | undefined {
  return (menu.submenus.find((entry) => entry.id === wanted.submenu) ?? menu.submenus.at(0))?.id;
}

/**
 * A control of the page a state shows.
 *
 * @param menu - The menu.
 * @param state - The selection of submenu tab and tab.
 * @param id - The id of the control; `undefined` finds none.
 * @returns The control, or `undefined` when the page has none with that id.
 */
export function findControl(
  menu: MenuDefinition,
  state: PageSelection,
  id: string | undefined,
): ControlDefinition | undefined {
  return pageOf(menu, state).controls.find((control) => control.id === id);
}
