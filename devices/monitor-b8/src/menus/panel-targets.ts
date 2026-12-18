import {
  CONTROL_WIDTH,
  EXIT_KEY,
  LIST_ROW_HEIGHT,
  SCROLL_ARROW_HEIGHT,
  SCROLL_BAR_WIDTH,
  controlBox,
  listBox,
  tabBox,
  tabRowOf,
} from "../screen/panel-layout.js";
import { takesInput } from "./menu-definition.js";
import { knobControls, pageOf, tabRowCount } from "./menu-pages.js";
import { EXIT_FOCUS_ID, controlFocusId, tabFocusId } from "./panel-ids.js";
import { LIST_VISIBLE_ROWS } from "./panel-list.js";

import type { FocusTarget, TargetRect } from "../input/focus-target.js";
import type { ScreenBox } from "../screen/layout.js";
import type { ChoiceControl, ControlDefinition, MenuDefinition } from "./menu-definition.js";
import type { PanelEvent } from "./panel-events.js";
import type { PanelState } from "./panel-state.js";

function rectOf(box: ScreenBox): TargetRect {
  return { x: box.left, y: box.top, width: box.width, height: box.height };
}

function target(
  id: string,
  box: ScreenBox,
  select: PanelEvent,
  enabled = true,
  knob = true,
): FocusTarget {
  return { id, rect: rectOf(box), enabled, knob, select };
}

/** The tabs of both rows, left to right, submenu tabs first (B8-SCR-082). */
function tabTargets(menu: MenuDefinition, state: PanelState): readonly FocusTarget[] {
  const page = pageOf(menu, state);
  const submenus = page.submenus.map((entry, index) =>
    target(
      tabFocusId("submenu", entry.id),
      tabBox(tabRowOf("submenu", page), page.submenus.length, index),
      { type: "panel.tab", level: "submenu", id: entry.id },
      entry.enabled,
    ),
  );
  const tabs = page.tabs.map((entry, index) =>
    target(
      tabFocusId("tab", entry.id),
      tabBox(tabRowOf("tab", page), page.tabs.length, index),
      { type: "panel.tab", level: "tab", id: entry.id },
      entry.enabled,
    ),
  );
  return [...submenus, ...tabs];
}

/** The two halves of a spinner: the left one steps down, the right one up (B8-SCR-085, OQ-1431). */
function spinnerHalves(control: ChoiceControl, box: ScreenBox): readonly FocusTarget[] {
  const half = Math.floor(box.width / 2);
  const focusAs = controlFocusId(control.id);
  return [
    {
      ...target(
        `${focusAs}.down`,
        { ...box, width: half },
        { type: "panel.step", control: control.id, delta: -1 },
        control.enabled,
        false,
      ),
      focusAs,
    },
    {
      ...target(
        `${focusAs}.up`,
        { ...box, left: box.left + half, width: box.width - half },
        { type: "panel.step", control: control.id, delta: 1 },
        control.enabled,
        false,
      ),
      focusAs,
    },
  ];
}

function controlTargets(control: ControlDefinition, tabRows: number): readonly FocusTarget[] {
  const box = controlBox(control, tabRows);
  const main = target(
    controlFocusId(control.id),
    box,
    { type: "panel.activate", control: control.id },
    control.enabled,
  );
  return control.kind === "spinner" || control.kind === "volume"
    ? [...spinnerHalves(control, box), main]
    : [main];
}

/**
 * The focus targets of an open panel in PANEL and EDIT, in the order of the knob (B8-SCR-082): the
 * tabs left to right (submenu tabs first), the content controls column by column, the exit key. A
 * disabled control is a target that takes no touch and that the knob skips (B8-SCR-075).
 *
 * @param menu - The open menu.
 * @param state - The state of the panel.
 * @returns The targets.
 */
export function panelTargets(menu: MenuDefinition, state: PanelState): readonly FocusTarget[] {
  const page = pageOf(menu, state);
  const tabRows = tabRowCount(page);
  const ordered = [
    ...knobControls(page.controls),
    ...page.controls.filter((control) => !control.enabled && takesInput(control)),
  ];
  return [
    ...tabTargets(menu, state),
    ...ordered.flatMap((control) => controlTargets(control, tabRows)),
    target(EXIT_FOCUS_ID, EXIT_KEY, { type: "panel.exit" }),
  ];
}

/** The whole screen: a release on it, outside everything before it in the list, closes the open list (UI07). */
const WHOLE_SCREEN: TargetRect = { x: 0, y: 0, width: 1280, height: 1024 };

/**
 * The focus targets while a drop-down list is open (UI05 to UI07, B8-SCR-087): the visible rows, the
 * scroll arrows of a list of more than five rows and, last, the whole screen, which closes the list
 * without a change. Every one leaves the focus on the field of the list; the panel's other controls
 * take no input. The Home key stays (UI11); the caller adds it before the catch-all.
 *
 * @param control - The control whose list is open.
 * @param state - The state of the panel.
 * @param tabRows - The rows of tabs of the page.
 * @param before - Targets that stay live and come before the catch-all (the Home key).
 * @returns The targets.
 */
export function listTargets(
  control: ChoiceControl,
  state: PanelState,
  tabRows: number,
  before: readonly FocusTarget[],
): readonly FocusTarget[] {
  const field = controlBox(control, tabRows);
  const count = control.choices.length;
  const visible = Math.min(count, LIST_VISIBLE_ROWS);
  const area = listBox(field, visible);
  const scrolled = count > LIST_VISIBLE_ROWS;
  const rowWidth = scrolled ? CONTROL_WIDTH - SCROLL_BAR_WIDTH : CONTROL_WIDTH;
  const focusAs = controlFocusId(control.id);
  const rows = Array.from({ length: visible }, (_unused, index): FocusTarget => ({
    ...target(
      `${focusAs}.row.${String(state.scroll + index)}`,
      {
        left: area.left,
        top: area.top + index * LIST_ROW_HEIGHT,
        width: rowWidth,
        height: LIST_ROW_HEIGHT,
      },
      { type: "panel.listRow", row: state.scroll + index },
      true,
      false,
    ),
    focusAs,
  }));
  const barLeft = area.left + CONTROL_WIDTH - SCROLL_BAR_WIDTH;
  const arrows = scrolled
    ? [
        { id: "up", top: area.top, delta: -1 as const },
        { id: "down", top: area.top + area.height - SCROLL_ARROW_HEIGHT, delta: 1 as const },
      ].map((arrow): FocusTarget => ({
        ...target(
          `${focusAs}.scroll.${arrow.id}`,
          { left: barLeft, top: arrow.top, width: SCROLL_BAR_WIDTH, height: SCROLL_ARROW_HEIGHT },
          { type: "panel.listScroll", delta: arrow.delta },
          true,
          false,
        ),
        focusAs,
      }))
    : [];
  return [
    ...rows,
    ...arrows,
    ...before,
    {
      id: `${focusAs}.outside`,
      rect: WHOLE_SCREEN,
      enabled: true,
      knob: false,
      focusAs,
      select: { type: "panel.listDismiss" },
    },
  ];
}
