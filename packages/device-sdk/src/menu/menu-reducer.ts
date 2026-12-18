import { MenuError } from "./menu-error.js";
import { moveIndex } from "./menu-navigation.js";
import { currentLevel, highlightedItem, initialHighlight, menuPath } from "./menu-state.js";
import { menuAddress } from "./menu-validation.js";

import type {
  ChoiceEditing,
  MenuEditing,
  MenuLevel,
  MenuState,
  NumericEditing,
} from "./menu-state.js";
import type {
  MenuItemBase,
  MenuValue,
  NumericRangeMenuItem,
  ValueChoiceMenuItem,
  ValueMenuItem,
} from "./menu-types.js";

/** One detent of the speed dial; positive is clockwise (down the list). */
export interface RotateEvent {
  readonly type: "rotate";
  /** Number of detents, a non-zero integer; negative is counter-clockwise. Zero changes nothing. */
  readonly delta: number;
}

/** The dial was pressed. */
export interface PressEvent {
  readonly type: "press";
}

/** The home key was pressed. */
export interface HomeEvent {
  readonly type: "home";
}

/** The menu timeout ran out. */
export interface TimeoutEvent {
  readonly type: "timeout";
}

/** An input to the menu. */
export type MenuEvent = RotateEvent | PressEvent | HomeEvent | TimeoutEvent;

/** Why the menu closed. */
export type MenuCloseReason = "home" | "timeout" | "select" | "back";

/** A value or action was selected; the device acts on it. */
export interface SelectIntent {
  readonly type: "select";
  /** Submenu row IDs leading to the item, then the item's own ID. */
  readonly path: readonly string[];
  /** `path` joined with `/`; the key of the value in `MenuState.values`. */
  readonly address: string;
  /** The new value of a value item; `undefined` for an action. */
  readonly value: MenuValue | undefined;
}

/** The menu closed; the device removes it. */
export interface CloseIntent {
  readonly type: "close";
  readonly reason: MenuCloseReason;
}

/** What the device must do as a result of an event. */
export type MenuIntent = SelectIntent | CloseIntent;

/** The result of {@link menuReducer}: the new state and the intents, in order. */
export interface MenuReduction {
  readonly state: MenuState;
  readonly intents: readonly MenuIntent[];
}

function unchanged(state: MenuState): MenuReduction {
  return { state, intents: [] };
}

function closeMenu(state: MenuState, reason: MenuCloseReason): MenuReduction {
  return {
    state: { ...state, status: "closed", editing: undefined },
    intents: [{ type: "close", reason }],
  };
}

function selectIntent(
  state: MenuState,
  item: MenuItemBase,
  value: MenuValue | undefined,
): SelectIntent {
  const path = [...menuPath(state), item.id];
  return { type: "select", path, address: menuAddress(path), value };
}

function replaceLevel(state: MenuState, level: MenuLevel): MenuState {
  return { ...state, levels: [...state.levels.slice(0, -1), level] };
}

function withValue(state: MenuState, item: ValueMenuItem, value: MenuValue): MenuState {
  const values = new Map(state.values);
  values.set(menuAddress([...menuPath(state), item.id]), value);
  return { ...state, values };
}

function assertValidDelta(delta: number): void {
  if (!Number.isInteger(delta)) {
    throw new MenuError("INVALID_EVENT", `rotate needs an integer delta, got ${String(delta)}`);
  }
}

function choiceEnabled(item: ValueChoiceMenuItem): readonly boolean[] {
  return item.choices.map((choice) => choice.disabled !== true);
}

function rotateChoice(state: MenuState, editing: ChoiceEditing, delta: number): MenuReduction {
  const { item } = editing;
  const highlighted = moveIndex(
    choiceEnabled(item),
    editing.highlighted,
    delta,
    item.wrap ?? false,
  );
  if (highlighted === editing.highlighted) {
    return unchanged(state);
  }
  const next: MenuState = { ...state, editing: { ...editing, highlighted } };
  const choice = item.choices.at(highlighted);
  if (item.applyLive !== true || choice === undefined) {
    return { state: next, intents: [] };
  }
  return {
    state: withValue(next, item, choice.value),
    intents: [selectIntent(state, item, choice.value)],
  };
}

function clamp(value: number, item: NumericRangeMenuItem): number {
  return Math.min(item.max, Math.max(item.min, value));
}

function rotateNumeric(state: MenuState, editing: NumericEditing, delta: number): MenuReduction {
  const { item } = editing;
  const value = clamp(editing.value + delta * item.step, item);
  if (value === editing.value) {
    return unchanged(state);
  }
  const next: MenuState = { ...state, editing: { ...editing, value } };
  if (item.applyLive !== true) {
    return { state: next, intents: [] };
  }
  return { state: withValue(next, item, value), intents: [selectIntent(state, item, value)] };
}

function rotate(state: MenuState, delta: number): MenuReduction {
  assertValidDelta(delta);
  if (delta === 0) {
    return unchanged(state);
  }
  const { editing } = state;
  if (editing?.kind === "choice") {
    return rotateChoice(state, editing, delta);
  }
  if (editing?.kind === "numeric") {
    return rotateNumeric(state, editing, delta);
  }
  const level = currentLevel(state);
  const enabled = level.menu.items.map((item) => item.disabled !== true);
  const highlighted = moveIndex(enabled, level.highlighted, delta, level.menu.wrap ?? false);
  return highlighted === level.highlighted
    ? unchanged(state)
    : { state: replaceLevel(state, { ...level, highlighted }), intents: [] };
}

function editedValue(editing: MenuEditing): MenuValue | undefined {
  return editing.kind === "numeric"
    ? editing.value
    : editing.item.choices.at(editing.highlighted)?.value;
}

function commitEditing(state: MenuState, editing: MenuEditing): MenuReduction {
  const ended: MenuState = { ...state, editing: undefined };
  const value = editedValue(editing);
  if (editing.item.applyLive === true || value === undefined) {
    // A live value was applied (and reported) at every move; the press only ends the editing.
    return { state: ended, intents: [] };
  }
  return {
    state: withValue(ended, editing.item, value),
    intents: [selectIntent(state, editing.item, value)],
  };
}

function openChoice(state: MenuState, item: ValueChoiceMenuItem): MenuReduction {
  const current = state.values.get(menuAddress([...menuPath(state), item.id]));
  const index = item.choices.findIndex((choice) => choice.value === current);
  const editing: ChoiceEditing = { kind: "choice", item, highlighted: Math.max(index, 0) };
  return { state: { ...state, editing }, intents: [] };
}

function openNumeric(state: MenuState, item: NumericRangeMenuItem): MenuReduction {
  const current = state.values.get(menuAddress([...menuPath(state), item.id]));
  const value = typeof current === "number" ? current : item.initialValue;
  const editing: NumericEditing = { kind: "numeric", item, value };
  return { state: { ...state, editing }, intents: [] };
}

function pressItem(state: MenuState): MenuReduction {
  const item = highlightedItem(state);
  switch (item?.kind) {
    case undefined:
      return unchanged(state);
    case "action": {
      const select = selectIntent(state, item, undefined);
      if (item.closeOnSelect !== true) {
        return { state, intents: [select] };
      }
      const closed = closeMenu(state, "select");
      return { state: closed.state, intents: [select, ...closed.intents] };
    }
    case "submenu": {
      const level: MenuLevel = {
        menu: item.menu,
        highlighted: initialHighlight(item.menu),
        viaItemId: item.id,
      };
      return { state: { ...state, levels: [...state.levels, level] }, intents: [] };
    }
    case "valueChoice":
      return openChoice(state, item);
    case "numericRange":
      return openNumeric(state, item);
    case "back":
      return state.levels.length > 1
        ? { state: { ...state, levels: state.levels.slice(0, -1) }, intents: [] }
        : closeMenu(state, "back");
  }
}

function press(state: MenuState): MenuReduction {
  return state.editing === undefined ? pressItem(state) : commitEditing(state, state.editing);
}

/**
 * The navigation rules of a data-defined menu, as a pure function.
 *
 * - `rotate` moves the highlight over enabled rows (no wrap unless the list
 *   says so); while a value is being edited it moves the drop-down highlight or
 *   changes the number instead.
 * - `press` runs the highlighted row: an action emits `select`, a submenu
 *   opens, a value row starts editing, `back` leaves the list. While editing,
 *   it commits the value (`select` with the value).
 * - `home` and `timeout` close the menu at once and drop an uncommitted edit.
 *
 * A closed menu ignores every event.
 *
 * @param state - The current state.
 * @param event - The input.
 * @returns The new state and the intents for the device.
 * @throws {MenuError} `INVALID_EVENT` for a `rotate` delta that is not an integer.
 */
export function menuReducer(state: MenuState, event: MenuEvent): MenuReduction {
  if (state.status === "closed") {
    return unchanged(state);
  }
  switch (event.type) {
    case "rotate":
      return rotate(state, event.delta);
    case "press":
      return press(state);
    case "home":
      return closeMenu(state, "home");
    case "timeout":
      return closeMenu(state, "timeout");
  }
}
