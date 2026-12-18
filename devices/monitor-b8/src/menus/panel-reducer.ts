import { takesInput } from "./menu-definition.js";
import { initialSelection, pageOf } from "./menu-pages.js";
import { controlFocusId } from "./panel-ids.js";
import { controlOf, firstFocus, menuOf, unchanged, withEffect } from "./panel-result.js";
import { listEvent, openList, stepValue } from "./panel-values.js";

import type {
  BarControl,
  ButtonControl,
  CheckboxControl,
  ChoiceControl,
  InputControl,
  MenuDefinition,
  OpenOutcome,
  RadioControl,
  SelectionControl,
} from "./menu-definition.js";
import type { PageSelection } from "./menu-pages.js";
import type {
  PanelActivateEvent,
  PanelEvent,
  PanelOpenEvent,
  PanelStepEvent,
  PanelTabEvent,
} from "./panel-events.js";
import type { PanelEnvironment, PanelResult } from "./panel-result.js";
import type { PanelState } from "./panel-state.js";

function newState(menu: MenuDefinition, selection: PageSelection): PanelState {
  return {
    menu: menu.id,
    submenu: selection.submenu,
    tab: selection.tab,
    mode: "panel",
    control: undefined,
    highlight: 0,
    scroll: 0,
    parent: undefined,
    openedBy: undefined,
  };
}

/** UI01, UI02, UI04: a menu opens, or replaces the open one; the open menu stays unchanged unless a tab is named (B8-SCR-090). */
function openMenu(
  current: PanelState | undefined,
  event: PanelOpenEvent,
  env: PanelEnvironment,
): PanelResult {
  const menu = env.menus(event.menu);
  if (menu === undefined) {
    return unchanged(current);
  }
  const named = event.submenu !== undefined || event.tab !== undefined;
  if (current?.menu === menu.id && !named) {
    return unchanged(current);
  }
  const selection = initialSelection(menu, { submenu: event.submenu, tab: event.tab });
  return { state: newState(menu, selection), focus: firstFocus(menu, selection), effects: [] };
}

/** B8-SCR-084, B8-OPT-060: a tab is selected and its page takes the focus; a tab marked "notice" shows it instead. */
function selectTab(state: PanelState, event: PanelTabEvent, env: PanelEnvironment): PanelResult {
  const menu = menuOf(state, env);
  if (menu === undefined) {
    return unchanged(state);
  }
  const page = pageOf(menu, state);
  const entry = (event.level === "submenu" ? page.submenus : page.tabs).find(
    (candidate) => candidate.id === event.id,
  );
  if (entry === undefined) {
    return unchanged(state);
  }
  if (!entry.enabled) {
    return unchanged(state);
  }
  if (entry.notice) {
    return withEffect(state, { type: "notice" });
  }
  const selection: PageSelection =
    event.level === "submenu"
      ? initialSelection(menu, { submenu: entry.id, tab: undefined })
      : { submenu: state.submenu, tab: entry.id };
  return {
    state: { ...state, ...selection, mode: "panel", control: undefined },
    focus: firstFocus(menu, selection),
    effects: [],
  };
}

/** A bar opens the menu of its parameter at its alarm tab in place of the open panel, with the focus on its control (B8-ALM-165, UI04). */
function openAlarmTab(state: PanelState, outcome: OpenOutcome, env: PanelEnvironment): PanelResult {
  const opened = openMenu(
    state,
    {
      type: "panel.open",
      menu: outcome.menu,
      ...(outcome.submenu === undefined ? {} : { submenu: outcome.submenu }),
      tab: outcome.tab,
    },
    env,
  );
  return outcome.focus === undefined || opened.state === state
    ? opened
    : { ...opened, focus: controlFocusId(outcome.focus) };
}

/** A button or selection key acts (B8-SCR-083). */
function runOutcome(
  state: PanelState,
  control: ButtonControl | SelectionControl | BarControl,
  env: PanelEnvironment,
): PanelResult {
  const { outcome } = control;
  if (outcome.kind === "notice") {
    return withEffect(state, { type: "notice" });
  }
  if (outcome.kind === "event") {
    return withEffect(state, { type: "raise", event: outcome.event });
  }
  if (outcome.kind === "open") {
    return openAlarmTab(state, outcome, env);
  }
  if (outcome.kind === "group") {
    return unchanged({ ...state, group: outcome.group });
  }
  const submenu = env.menus(outcome.menu);
  if (submenu === undefined) {
    return unchanged(state);
  }
  const selection = initialSelection(submenu, { submenu: undefined, tab: undefined });
  return {
    state: { ...newState(submenu, selection), parent: state, openedBy: control.id },
    focus: firstFocus(submenu, selection),
    effects: [],
  };
}

/** A check box toggles and a radio button is selected; the owner applies the value (B8-SCR-078, B8-SCR-083). */
function setMark(
  state: PanelState,
  control: CheckboxControl | RadioControl,
  env: PanelEnvironment,
): PanelResult {
  if (control.kind === "radio") {
    return withEffect(state, { type: "valueSet", control: control.group, value: control.option });
  }
  const on = (env.values.numbers.get(control.id) ?? 0) !== 0;
  return withEffect(state, { type: "valueSet", control: control.id, value: on ? 0 : 1 });
}

/** A drop-down list opens; one that is not in scope shows the Not Implemented notice instead (B8-ECG-054, B8-CO2-015). */
function activateList(
  state: PanelState,
  control: ChoiceControl,
  env: PanelEnvironment,
): PanelResult {
  return control.notice ? withEffect(state, { type: "notice" }) : openList(state, control, env);
}

/** B8-SCR-083: a control that takes input acts by its kind. */
function activateInput(
  state: PanelState,
  control: InputControl,
  env: PanelEnvironment,
): PanelResult {
  switch (control.kind) {
    case "button":
    case "selection":
    case "bar":
      return runOutcome(state, control, env);
    case "list":
      return activateList(state, control, env);
    case "spinner":
    case "volume":
      return unchanged({ ...state, mode: "edit", control: control.id });
    case "checkbox":
    case "radio":
      return setMark(state, control, env);
  }
}

/** B8-SCR-083: the control acts by its kind; a disabled control and a text, scale or band do nothing (B8-SCR-075). */
function activate(
  state: PanelState,
  event: PanelActivateEvent,
  env: PanelEnvironment,
): PanelResult {
  const control = controlOf(state, env, event.control);
  return control?.enabled === true && takesInput(control)
    ? activateInput(state, control, env)
    : unchanged(state);
}

/** The exit key: `Previous Menu` returns to the parent page with its tab, `Close` closes (B8-SCR-077). */
function exitPanel(state: PanelState): PanelResult {
  if (state.parent === undefined) {
    return unchanged(undefined);
  }
  const focus = state.openedBy === undefined ? undefined : controlFocusId(state.openedBy);
  return { state: state.parent, focus, effects: [] };
}

function step(state: PanelState, event: PanelStepEvent, env: PanelEnvironment): PanelResult {
  return stepValue(state, event.control, event.delta, env);
}

/** Whether the event belongs to the open drop-down list; the other controls take no input while it is open (B8-SCR-087). */
function isListEvent(event: PanelEvent): boolean {
  return (
    event.type === "panel.listRow" ||
    event.type === "panel.listScroll" ||
    event.type === "panel.listDismiss"
  );
}

/** The events of an open panel, applied to it (everything but `panel.open`). */
function stepOpenPanel(
  state: PanelState,
  event: Exclude<PanelEvent, PanelOpenEvent>,
  env: PanelEnvironment,
): PanelResult {
  switch (event.type) {
    case "panel.tab":
      return selectTab(state, event, env);
    case "panel.activate":
      return activate(state, event, env);
    case "panel.exit":
      return exitPanel(state);
    case "panel.step":
      return step(state, event, env);
    case "panel.listRow":
    case "panel.listScroll":
    case "panel.listDismiss":
      return listEvent(state, event, env);
  }
}

/**
 * The reducer of the menu panel: one input in, the next state, the focus and the effects out. It
 * is pure; the machine applies the result (UI01 to UI13 of 02).
 *
 * @param state - The open panel, or `undefined` for none.
 * @param event - The panel event.
 * @param env - The menus and the values of the open menu.
 * @returns The result.
 */
export function panelStep(
  state: PanelState | undefined,
  event: PanelEvent,
  env: PanelEnvironment,
): PanelResult {
  if (event.type === "panel.open") {
    return openMenu(state, event, env);
  }
  const blocked = state?.mode === "list" && !isListEvent(event);
  return state === undefined || blocked ? unchanged(state) : stepOpenPanel(state, event, env);
}
