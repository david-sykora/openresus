import { LIST_VISIBLE_ROWS, clamp, scrollToFollow, scrollToShow } from "./panel-list.js";
import { controlOf, unchanged, withEffect } from "./panel-result.js";

import type { ChoiceControl } from "./menu-definition.js";
import type {
  PanelListDismissEvent,
  PanelListRowEvent,
  PanelListScrollEvent,
} from "./panel-events.js";
import type { PanelEnvironment, PanelResult } from "./panel-result.js";
import type { PanelState } from "./panel-state.js";

function currentValue(env: PanelEnvironment, id: string, count: number): number {
  return clamp(env.values.numbers.get(id) ?? 0, 0, count - 1);
}

/** UI05: a drop-down list opens at its current value (B8-SCR-086). */
export function openList(
  state: PanelState,
  control: ChoiceControl,
  env: PanelEnvironment,
): PanelResult {
  const count = control.choices.length;
  if (count === 0) {
    return unchanged(state);
  }
  const highlight = currentValue(env, control.id, count);
  return {
    state: {
      ...state,
      mode: "list",
      control: control.id,
      highlight,
      scroll: scrollToShow(highlight, count),
    },
    focus: undefined,
    effects: [],
  };
}

/** B8-SCR-085: a spinner steps by one choice, without wrapping; at the end of the range it stays. */
export function stepValue(
  state: PanelState,
  controlId: string | undefined,
  delta: -1 | 1,
  env: PanelEnvironment,
): PanelResult {
  const control = controlOf(state, env, controlId);
  if (control?.enabled !== true || (control.kind !== "spinner" && control.kind !== "volume")) {
    return unchanged(state);
  }
  const current = currentValue(env, control.id, control.choices.length);
  const next = clamp(current + delta, 0, control.choices.length - 1);
  return next === current
    ? unchanged(state)
    : withEffect(state, { type: "valueSet", control: control.id, value: next });
}

function choiceCount(state: PanelState, env: PanelEnvironment): number {
  const control = controlOf(state, env, state.control);
  return control?.kind === "list" ? control.choices.length : 0;
}

/** UI06: a row of the open list applies its value and closes the list. */
function applyRow(state: PanelState, row: number, env: PanelEnvironment): PanelResult {
  const count = choiceCount(state, env);
  if (state.mode !== "list" || state.control === undefined || count === 0) {
    return unchanged(state);
  }
  return {
    state: { ...state, mode: "panel", control: undefined },
    focus: undefined,
    effects: [{ type: "valueSet", control: state.control, value: clamp(row, 0, count - 1) }],
  };
}

function listRow(state: PanelState, event: PanelListRowEvent, env: PanelEnvironment): PanelResult {
  return applyRow(state, event.row, env);
}

/** B8-SCR-087: a scroll arrow scrolls the list one row. */
function listScroll(
  state: PanelState,
  event: PanelListScrollEvent,
  env: PanelEnvironment,
): PanelResult {
  const count = choiceCount(state, env);
  if (state.mode !== "list") {
    return unchanged(state);
  }
  const scroll = clamp(state.scroll + event.delta, 0, count - LIST_VISIBLE_ROWS);
  return unchanged({ ...state, scroll });
}

export function listEvent(
  state: PanelState,
  event: PanelListRowEvent | PanelListScrollEvent | PanelListDismissEvent,
  env: PanelEnvironment,
): PanelResult {
  switch (event.type) {
    case "panel.listRow":
      return listRow(state, event, env);
    case "panel.listScroll":
      return listScroll(state, event, env);
    case "panel.listDismiss":
      return unchanged(
        state.mode === "list" ? { ...state, mode: "panel", control: undefined } : state,
      );
  }
}

/**
 * One knob detent while a list is open or a spinner is in the edit state (B8-SCR-085, B8-SCR-087,
 * B8-CTL-036): in a list the highlight moves one row, scrolling as needed, without wrapping; in the
 * edit state the value steps one choice (clockwise up). In PANEL the focus moves instead and the
 * panel does not change.
 *
 * @param state - The open panel.
 * @param delta - The detent: `1` clockwise.
 * @param env - The menus and the values of the open menu.
 * @returns The result.
 */
export function panelDetent(state: PanelState, delta: -1 | 1, env: PanelEnvironment): PanelResult {
  if (state.mode === "edit") {
    return stepValue(state, state.control, delta, env);
  }
  const count = choiceCount(state, env);
  if (state.mode !== "list" || count === 0) {
    return unchanged(state);
  }
  const highlight = clamp(state.highlight + delta, 0, count - 1);
  return unchanged({ ...state, highlight, scroll: scrollToFollow(state.scroll, highlight, count) });
}

/**
 * A knob press while a list is open or a spinner is in the edit state (UI06, UI10): it applies the
 * highlighted row and closes the list, or leaves the edit state.
 *
 * @param state - The open panel.
 * @param env - The menus and the values of the open menu.
 * @returns The result.
 */
export function panelPress(state: PanelState, env: PanelEnvironment): PanelResult {
  if (state.mode === "list") {
    return applyRow(state, state.highlight, env);
  }
  return unchanged(leaveEdit(state));
}

/**
 * Leaves the edit state; any touch does it (UI10, B8-SCR-085). Other states are unchanged.
 *
 * @param state - The open panel.
 * @returns The panel without the edit state.
 */
export function leaveEdit(state: PanelState): PanelState {
  return state.mode === "edit" ? { ...state, mode: "panel", control: undefined } : state;
}
