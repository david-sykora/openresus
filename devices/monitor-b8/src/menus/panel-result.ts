import { findControl, knobControls, pageOf } from "./menu-pages.js";
import { EXIT_FOCUS_ID, controlFocusId, tabFocusId } from "./panel-ids.js";

import type { FocusTargetId } from "../input/focus-target.js";
import type {
  ControlDefinition,
  EventOutcome,
  MenuDefinition,
  MenuLookup,
  PanelValues,
} from "./menu-definition.js";
import type { PageSelection } from "./menu-pages.js";
import type { PanelState } from "./panel-state.js";

/** What the reducer reads besides the panel state: the menus, and the values of the open menu. */
export interface PanelEnvironment {
  readonly menus: MenuLookup;
  readonly values: PanelValues;
}

/** The Not Implemented notice shows (B8-OPT-022, B8-OPT-060, B8-OPT-064). */
export interface NoticeEffect {
  readonly type: "notice";
}

/** The event of a function outside the panel is raised (B8-OPT-052). */
export interface RaiseEffect {
  readonly type: "raise";
  readonly event: EventOutcome["event"];
}

/** A value was set and applies at once (B8-SCR-078). */
export interface ValueSetEffect {
  readonly type: "valueSet";
  readonly control: string;
  readonly value: number;
}

/** What the machine does for the panel besides keeping its state. */
export type PanelEffect = NoticeEffect | RaiseEffect | ValueSetEffect;

/** The result of an input: the new panel (`undefined` once it is closed), a new focus and the effects. */
export interface PanelResult {
  readonly state: PanelState | undefined;
  /** The focus id to move to; `undefined` keeps the focus where it is. */
  readonly focus: FocusTargetId | undefined;
  readonly effects: readonly PanelEffect[];
}

/** A result that changes nothing but the state. */
export function unchanged(state: PanelState | undefined): PanelResult {
  return { state, focus: undefined, effects: [] };
}

/** A result that keeps the focus and has one effect. */
export function withEffect(state: PanelState, effect: PanelEffect): PanelResult {
  return { state, focus: undefined, effects: [effect] };
}

/**
 * The focus a page takes when it opens or a tab is selected (B8-SCR-081, B8-SCR-084): its first
 * enabled control; a page without one takes the selected tab, and a menu without tabs the exit key.
 *
 * @param menu - The menu.
 * @param selection - The selected submenu tab and tab.
 * @returns The focus id.
 */
export function firstFocus(menu: MenuDefinition, selection: PageSelection): FocusTargetId {
  const page = pageOf(menu, selection);
  const first = knobControls(page.controls).at(0);
  if (first !== undefined) {
    return controlFocusId(first.id);
  }
  if (page.selectedTab !== undefined) {
    return tabFocusId("tab", page.selectedTab.id);
  }
  const submenu =
    page.submenus.find((entry) => entry.id === selection.submenu) ?? page.submenus.at(0);
  return submenu === undefined ? EXIT_FOCUS_ID : tabFocusId("submenu", submenu.id);
}

/** The menu of an open panel. */
export function menuOf(state: PanelState, env: PanelEnvironment): MenuDefinition | undefined {
  return env.menus(state.menu);
}

/** A control of the page of an open panel. */
export function controlOf(
  state: PanelState,
  env: PanelEnvironment,
  id: string | undefined,
): ControlDefinition | undefined {
  const menu = menuOf(state, env);
  return menu === undefined ? undefined : findControl(menu, state, id);
}
