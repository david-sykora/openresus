import { FOOTER_EXIT, FOOTER_PREVIOUS } from "./menu-types.js";
import { LIST_MAX_ROWS, scrolledFirst } from "./panel-geometry.js";

import type { MonitorD3Event } from "../machine/events.js";
import type {
  ButtonItem,
  DropDownItem,
  ListEdit,
  MenuCatalogue,
  MenuDefinition,
  MenuId,
  MenuItem,
  MenuView,
  NumericBounds,
  NumericItem,
  PanelEdit,
  PanelState,
} from "./menu-types.js";

/**
 * The one panel reducer (D3-SCR-071 to D3-SCR-075): a pure interpretation of a menu definition. The
 * components only draw the state it returns; the machine carries out the events it asks for.
 */

/** What one input did to the panel. */
export interface PanelStep {
  /** The panel after the input; `undefined` when it closed. */
  readonly panel: PanelState | undefined;
  /** The events the input raises, in order (the function of a button, the value of a field, the notice). */
  readonly events: readonly MonitorD3Event[];
  /** Whether the input had an effect, so that it plays the key tone (D3-CTL-025, OQ-2407). */
  readonly effect: boolean;
}

/** A step that changes nothing: no effect, no tone (D3-CTL-023). */
function unchanged(panel: PanelState): PanelStep {
  return { panel, events: [], effect: false };
}

/** The definition of a menu; a menu that is not in the catalogue has none. */
function definitionOf(menus: MenuCatalogue, id: MenuId): MenuDefinition | undefined {
  return menus.get(id);
}

/** The item of a menu with an id. */
export function itemOf(definition: MenuDefinition, id: string): MenuItem | undefined {
  return definition.items.find((item) => item.id === id);
}

/** Whether an item is disabled by the view (D3-SCR-069). */
export function isDisabled(item: MenuItem, view: MenuView): boolean {
  return item.disabled?.(view) ?? false;
}

/** Row by row: the row first, then the column (D3-SCR-071). */
function compareRowsFirst(left: MenuItem, right: MenuItem): number {
  return left.row === right.row ? left.column - right.column : left.row - right.row;
}

/** Column by column: the column first, then the row. */
function compareColumnsFirst(left: MenuItem, right: MenuItem): number {
  return left.column === right.column ? left.row - right.row : left.column - right.column;
}

/**
 * The ids of the focusable controls in the order of the knob (D3-SCR-071): the enabled
 * items row by row or column by column, then the footer from left to right.
 *
 * @param definition - The menu.
 * @param view - The device state the menu reads.
 * @param page - The page of a table body; the items of other pages are left out.
 * @returns The ids, disabled items left out.
 */
export function focusOrderOf(
  definition: MenuDefinition,
  view: MenuView,
  page = 0,
): readonly string[] {
  const byPlace = (left: MenuItem, right: MenuItem): number =>
    definition.order === "rows" ? compareRowsFirst(left, right) : compareColumnsFirst(left, right);
  const items = definition.items
    .filter((item) => (item.page ?? page) === page && !isDisabled(item, view))
    .toSorted(byPlace)
    .map((item) => item.id);
  const footer = definition.footer === "exit" ? [FOOTER_EXIT] : [FOOTER_PREVIOUS, FOOTER_EXIT];
  return [...items, ...footer];
}

/**
 * Opens a panel on its first control (D3-SCR-071); a shell without items opens on `Exit`.
 *
 * @param menus - The menus of the device.
 * @param id - The menu to open.
 * @param view - The device state the menu reads.
 * @returns The panel, or `undefined` for a menu that is not in the catalogue.
 */
export function openPanel(
  menus: MenuCatalogue,
  id: MenuId,
  view: MenuView,
): PanelState | undefined {
  const definition = definitionOf(menus, id);
  const [first] = definition === undefined ? [] : focusOrderOf(definition, view);
  return definition === undefined || first === undefined
    ? undefined
    : { menu: id, focus: first, edit: undefined, parents: [] };
}

/** The panel moves to a control, an edit closed. */
function focused(panel: PanelState, focus: string): PanelState {
  return { ...panel, focus, edit: undefined };
}

/** One detent with no edit open: the focus moves to the next or previous control and wraps (MN10). */
function moveFocus(
  definition: MenuDefinition,
  view: MenuView,
  panel: PanelState,
  delta: -1 | 1,
): PanelStep {
  const order = focusOrderOf(definition, view, panel.page ?? 0);
  const index = order.indexOf(panel.focus);
  const next = order.at((Math.max(index, 0) + delta + order.length) % order.length);
  return next === undefined || next === panel.focus
    ? unchanged(panel)
    : { panel: focused(panel, next), events: [], effect: true };
}

/** The range a numeric field may take now: the range of the item, or the narrower one its owner gives (D3-ALM-190). */
function boundsOf(item: NumericItem, view: MenuView): NumericBounds {
  return item.bounds?.(view) ?? { min: item.min, max: item.max };
}

/** The value of a numeric field after a detent: one step, no wrap (MN18). */
function steppedNumber(item: NumericItem, view: MenuView, value: number, delta: -1 | 1): number {
  const { min, max } = boundsOf(item, view);
  return Math.min(Math.max(value + delta * item.step, min), max);
}

/** One detent in a numeric edit: the value moves one step and stops at the ends; some fields apply it at each detent (D3-SCR-074). */
function stepNumber(
  item: NumericItem,
  view: MenuView,
  panel: PanelState,
  value: number,
  delta: -1 | 1,
): PanelStep {
  const next = steppedNumber(item, view, value, delta);
  if (next === value) {
    return unchanged(panel);
  }
  return {
    panel: { ...panel, edit: { kind: "number", itemId: item.id, value: next } },
    events: item.applyAtEachDetent === true ? [item.apply(view, next)] : [],
    effect: true,
  };
}

/** One detent in a list: the highlight moves, no wrap, and the window scrolls with it (MN15, D3-SCR-073). */
function stepList(item: DropDownItem, panel: PanelState, edit: ListEdit, delta: -1 | 1): PanelStep {
  const index = Math.min(Math.max(edit.index + delta, 0), item.choices.length - 1);
  if (index === edit.index) {
    return unchanged(panel);
  }
  const first = scrolledFirst(edit.first, index, Math.min(item.choices.length, LIST_MAX_ROWS));
  return {
    panel: { ...panel, edit: { kind: "list", itemId: item.id, index, first } },
    events: [],
    effect: true,
  };
}

/**
 * One detent of the navigation knob in the panel (D3-CTL-053, D3-CTL-056, MN10, MN15, MN18): with no
 * edit it moves the focus over the controls and wraps; in a list it moves the highlight, in a
 * numeric edit the value, both without wrap.
 *
 * @param menus - The menus of the device.
 * @param view - The device state the menus read.
 * @param panel - The open panel.
 * @param delta - `1` clockwise, `-1` counter-clockwise.
 * @returns What the detent did.
 */
export function rotatePanel(
  menus: MenuCatalogue,
  view: MenuView,
  panel: PanelState,
  delta: -1 | 1,
): PanelStep {
  const definition = definitionOf(menus, panel.menu);
  if (definition === undefined) {
    return unchanged(panel);
  }
  return panel.edit === undefined
    ? moveFocus(definition, view, panel, delta)
    : rotateEdit(definition, view, panel, panel.edit, delta);
}

/** One detent while an edit is open: the highlight of the list or the value of the numeric field moves. */
function rotateEdit(
  definition: MenuDefinition,
  view: MenuView,
  panel: PanelState,
  edit: PanelEdit,
  delta: -1 | 1,
): PanelStep {
  const item = itemOf(definition, edit.itemId);
  if (edit.kind === "list" && item?.kind === "dropdown") {
    return stepList(item, panel, edit, delta);
  }
  if (edit.kind === "number" && item?.kind === "numeric") {
    return stepNumber(item, view, panel, edit.value, delta);
  }
  return unchanged(panel);
}

/** A button: it opens its submenu on a new panel with the opener remembered (MN12), or runs its function (MN11). */
function pressButton(
  menus: MenuCatalogue,
  definition: MenuDefinition,
  view: MenuView,
  panel: PanelState,
  item: ButtonItem,
): PanelStep {
  const { action } = item;
  if (action.type === "page") {
    return pressPage(definition, panel, action.delta);
  }
  if (action.type === "submenu") {
    const opened = openPanel(menus, action.menu, view);
    return opened === undefined
      ? unchanged(panel)
      : {
          panel: { ...opened, parents: [...panel.parents, { menu: panel.menu, focus: item.id }] },
          events: [],
          effect: true,
        };
  }
  const run = action.run(view);
  return { panel: run.then === "close" ? undefined : panel, events: run.events, effect: true };
}

/** A press on a field enters its edit on the value in force (MN14, MN17). */
function enterFieldEdit(
  view: MenuView,
  panel: PanelState,
  item: DropDownItem | NumericItem,
): PanelStep {
  if (item.kind === "numeric") {
    return {
      panel: { ...panel, edit: { kind: "number", itemId: item.id, value: item.current(view) } },
      events: [],
      effect: true,
    };
  }
  const current = item.current(view);
  const found = item.choices.findIndex((choice) => choice.value === current);
  const index = Math.max(found, 0);
  const visible = Math.min(item.choices.length, LIST_MAX_ROWS);
  return {
    panel: {
      ...panel,
      edit: { kind: "list", itemId: item.id, index, first: scrolledFirst(0, index, visible) },
    },
    events: [],
    effect: true,
  };
}

/** A press while an edit is open applies the value and ends the edit (MN16, MN19). */
function applyEdit(definition: MenuDefinition, view: MenuView, panel: PanelState): PanelStep {
  const { edit } = panel;
  const ended: PanelState = { ...panel, edit: undefined };
  const item = edit === undefined ? undefined : itemOf(definition, edit.itemId);
  const event = edit === undefined ? undefined : appliedEvent(item, edit, view);
  return event === undefined ? unchanged(ended) : { panel: ended, events: [event], effect: true };
}

/** The event that applies the value of an edit: the highlighted choice of a list or the value of a numeric field. */
function appliedEvent(
  item: MenuItem | undefined,
  edit: PanelEdit,
  view: MenuView,
): MonitorD3Event | undefined {
  if (edit.kind === "list" && item?.kind === "dropdown") {
    const choice = item.choices.at(edit.index);
    return choice === undefined ? undefined : item.apply(view, choice.value);
  }
  return edit.kind === "number" && item?.kind === "numeric"
    ? item.apply(view, edit.value)
    : undefined;
}

/** A press on `Previous Menu` returns to the parent with the focus on the item that opened the submenu (MN13). */
function pressPrevious(panel: PanelState): PanelStep {
  const parent = panel.parents.at(-1);
  return parent === undefined
    ? { panel: undefined, events: [], effect: true }
    : {
        panel: {
          menu: parent.menu,
          focus: parent.focus,
          edit: undefined,
          parents: panel.parents.slice(0, -1),
        },
        events: [],
        effect: true,
      };
}

/** A press on a page arrow: one page back or forward, no wrap; at the first or the last page it does nothing (D3-ALM-187). */
function pressPage(definition: MenuDefinition, panel: PanelState, delta: -1 | 1): PanelStep {
  const page = panel.page ?? 0;
  const next = Math.min(Math.max(page + delta, 0), (definition.pages ?? 1) - 1);
  return next === page
    ? unchanged(panel)
    : { panel: { ...panel, page: next, edit: undefined }, events: [], effect: true };
}

/** A press on a control that is marked "notice": the notice and nothing else (D3-OPT-060 to D3-OPT-062). */
function pressNotice(panel: PanelState): PanelStep {
  return { panel, events: [{ type: "notice.show" }], effect: true };
}

/**
 * A press of the navigation knob in the panel (D3-SCR-072, MN11 to MN20): in an edit it applies the
 * value and ends it; on a control it runs a button, opens a submenu, enters a field's edit, goes to
 * the parent menu or closes the panel.
 *
 * @param menus - The menus of the device.
 * @param view - The device state the menus read.
 * @param panel - The open panel.
 * @returns What the press did.
 */
export function pressPanel(menus: MenuCatalogue, view: MenuView, panel: PanelState): PanelStep {
  const definition = definitionOf(menus, panel.menu);
  if (definition === undefined) {
    return unchanged(panel);
  }
  if (panel.edit !== undefined) {
    return applyEdit(definition, view, panel);
  }
  if (panel.focus === FOOTER_EXIT) {
    return { panel: undefined, events: [], effect: true };
  }
  if (panel.focus === FOOTER_PREVIOUS) {
    return pressPrevious(panel);
  }
  const item = itemOf(definition, panel.focus);
  if (item === undefined || isDisabled(item, view)) {
    return unchanged(panel);
  }
  if (item.notice === true) {
    return pressNotice(panel);
  }
  return item.kind === "button"
    ? pressButton(menus, definition, view, panel, item)
    : enterFieldEdit(view, panel, item);
}
