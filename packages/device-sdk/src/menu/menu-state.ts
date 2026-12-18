import type { TranslationKey } from "@openresus/i18n";

import { MenuError } from "./menu-error.js";
import { firstEnabledIndex } from "./menu-navigation.js";
import { indexValueItems, isValidValue, menuAddress, validateMenu } from "./menu-validation.js";

import type {
  MenuDefinition,
  MenuItem,
  MenuValue,
  NumericRangeMenuItem,
  ValueChoiceMenuItem,
} from "./menu-types.js";

/** One open list of the menu path: a menu and its highlighted row. */
export interface MenuLevel {
  readonly menu: MenuDefinition;
  /** Index of the highlighted row. */
  readonly highlighted: number;
  /** ID of the submenu row that opened this level; `undefined` for the root. */
  readonly viaItemId: string | undefined;
}

/** A drop-down of a value-choice item is open. */
export interface ChoiceEditing {
  readonly kind: "choice";
  readonly item: ValueChoiceMenuItem;
  /** Index of the highlighted entry of the drop-down. */
  readonly highlighted: number;
}

/** A numeric value is being changed. */
export interface NumericEditing {
  readonly kind: "numeric";
  readonly item: NumericRangeMenuItem;
  /** The value as it is shown while editing. */
  readonly value: number;
}

/** A value that is being edited in the current menu. */
export type MenuEditing = ChoiceEditing | NumericEditing;

/** The state of an open or closed menu; replaced, never changed, by `menuReducer`. */
export interface MenuState {
  /** `closed` after a `close` intent; a closed menu ignores all events. */
  readonly status: "open" | "closed";
  /** The path from the root menu to the current list; never empty. */
  readonly levels: readonly MenuLevel[];
  /** The value being edited in the current list, if any. */
  readonly editing: MenuEditing | undefined;
  /** Committed values by address (see {@link menuAddress}). */
  readonly values: ReadonlyMap<string, MenuValue>;
}

/**
 * Index of the row that is highlighted when a menu opens.
 *
 * @param menu - A valid menu.
 * @returns `initialIndex`, or the first enabled row.
 */
export function initialHighlight(menu: MenuDefinition): number {
  return menu.initialIndex ?? firstEnabledIndex(menu.items.map((item) => item.disabled !== true));
}

/**
 * Opens a menu.
 *
 * @param definition - The root menu (validated here).
 * @param values - Current values by address, overriding the `initialValue` of the items.
 * @returns The open state with the initial row highlighted.
 * @throws {MenuError} `INVALID_MENU` for an invalid definition, `INVALID_VALUE`
 *   for an address that is no value item or a value that item does not allow.
 */
export function createMenuState(
  definition: MenuDefinition,
  values: ReadonlyMap<string, MenuValue> = new Map(),
): MenuState {
  validateMenu(definition);
  const items = indexValueItems(definition);
  const merged = new Map<string, MenuValue>();
  for (const [address, item] of items) {
    merged.set(address, item.initialValue);
  }
  for (const [address, value] of values) {
    const item = items.get(address);
    if (item === undefined || !isValidValue(item, value)) {
      throw new MenuError("INVALID_VALUE", `Value ${String(value)} is not valid for ${address}`);
    }
    merged.set(address, value);
  }
  return {
    status: "open",
    levels: [{ menu: definition, highlighted: initialHighlight(definition), viaItemId: undefined }],
    editing: undefined,
    values: merged,
  };
}

/**
 * The innermost open list.
 *
 * @param state - The menu state.
 * @returns The current level.
 */
export function currentLevel(state: MenuState): MenuLevel {
  const level = state.levels.at(-1);
  if (level === undefined) {
    throw new MenuError("INVALID_MENU", "A menu state needs at least one level");
  }
  return level;
}

/**
 * The row that is highlighted in the current list.
 *
 * @param state - The menu state.
 * @returns The item, or `undefined` when the index points at no row.
 */
export function highlightedItem(state: MenuState): MenuItem | undefined {
  const level = currentLevel(state);
  return level.menu.items[level.highlighted];
}

/**
 * The IDs from the root to the current list: the IDs of the submenu rows that
 * were opened (empty at the root).
 *
 * @param state - The menu state.
 * @returns The submenu row IDs.
 */
export function menuPath(state: MenuState): readonly string[] {
  return state.levels.flatMap((level) => (level.viaItemId === undefined ? [] : [level.viaItemId]));
}

/**
 * The titles of all open lists, root first, for a title such as `Options / Patient`.
 *
 * @param state - The menu state.
 * @returns Title keys, one per level.
 */
export function menuTitlePath(state: MenuState): readonly TranslationKey[] {
  return state.levels.map((level) => level.menu.titleKey);
}

/**
 * The committed value of a value item in the current list.
 *
 * @param state - The menu state.
 * @param item - A value item of the current list.
 * @returns The value; `undefined` for an item that is not part of this menu.
 */
export function menuValue(
  state: MenuState,
  item: ValueChoiceMenuItem | NumericRangeMenuItem,
): MenuValue | undefined {
  return state.values.get(menuAddress([...menuPath(state), item.id]));
}
