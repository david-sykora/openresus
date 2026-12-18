import { MenuError } from "./menu-error.js";
import { firstEnabledIndex } from "./menu-navigation.js";

import type { MenuDefinition, MenuItem, MenuValue, ValueMenuItem } from "./menu-types.js";

/** Separator of the path segments in a value address. */
const PATH_SEPARATOR = "/";

/**
 * The address of an item: its path (IDs of the submenu rows that lead to its
 * menu, then its own ID) joined with `/`. Values are stored by address.
 *
 * @param path - IDs from the root menu to the item.
 * @returns The address string.
 */
export function menuAddress(path: readonly string[]): string {
  return path.join(PATH_SEPARATOR);
}

/**
 * Whether `value` is allowed for a value item.
 *
 * @param item - The value item.
 * @param value - The candidate value.
 * @returns True for the value of one of the choices, or a number within the range.
 */
export function isValidValue(item: ValueMenuItem, value: MenuValue): boolean {
  if (item.kind === "valueChoice") {
    return item.choices.some((choice) => choice.value === value);
  }
  return (
    typeof value === "number" && Number.isFinite(value) && value >= item.min && value <= item.max
  );
}

function assertValidId(kind: string, id: string): void {
  if (id === "" || id.includes(PATH_SEPARATOR)) {
    throw new MenuError(
      "INVALID_MENU",
      `A ${kind} ID must not be empty or contain "/", got "${id}"`,
    );
  }
}

function assertValidValueItem(item: ValueMenuItem): void {
  if (item.kind === "valueChoice") {
    const values = new Set(item.choices.map((choice) => choice.value));
    if (item.choices.length === 0 || values.size !== item.choices.length) {
      throw new MenuError(
        "INVALID_MENU",
        `Item ${item.id}: needs at least one choice, each with its own value`,
      );
    }
    if (!values.has(item.initialValue)) {
      throw new MenuError(
        "INVALID_MENU",
        `Item ${item.id}: initialValue is not one of the choices`,
      );
    }
    return;
  }
  const finite = [item.min, item.max, item.step, item.initialValue].every(Number.isFinite);
  if (!finite || item.step <= 0 || item.min > item.max || !isValidValue(item, item.initialValue)) {
    throw new MenuError(
      "INVALID_MENU",
      `Item ${item.id}: needs a finite range with step > 0 and an initial value inside it`,
    );
  }
}

function assertValidItem(item: MenuItem, seen: Set<string>): void {
  assertValidId("item", item.id);
  if (seen.has(item.id)) {
    throw new MenuError("INVALID_MENU", `Duplicate item ID ${item.id}`);
  }
  seen.add(item.id);
  if (item.kind === "valueChoice" || item.kind === "numericRange") {
    assertValidValueItem(item);
  } else if (item.kind === "submenu") {
    assertValidMenu(item.menu);
  }
}

function assertValidMenu(menu: MenuDefinition): void {
  assertValidId("menu", menu.id);
  const enabled = menu.items.map((item) => item.disabled !== true);
  if (firstEnabledIndex(enabled) < 0) {
    throw new MenuError("INVALID_MENU", `Menu ${menu.id}: needs at least one enabled item`);
  }
  const seen = new Set<string>();
  for (const item of menu.items) {
    assertValidItem(item, seen);
  }
  const { initialIndex } = menu;
  if (initialIndex !== undefined && !(initialIndex >= 0 && enabled.at(initialIndex) === true)) {
    throw new MenuError(
      "INVALID_MENU",
      `Menu ${menu.id}: initialIndex ${String(initialIndex)} is not an enabled row`,
    );
  }
}

/**
 * Checks a menu definition and all its submenus.
 *
 * @param menu - The root menu.
 * @throws {MenuError} `INVALID_MENU` when a menu has no enabled row, an ID is
 *   empty, contains `/` or repeats within a menu, the initial row is out of
 *   range or disabled, a choice list is empty or has repeated values, the
 *   initial value is not valid, or a numeric range is not finite, has a step
 *   not greater than 0 or has `min` above `max`.
 */
export function validateMenu(menu: MenuDefinition): void {
  assertValidMenu(menu);
}

/**
 * Collects the value items of a menu tree by address.
 *
 * @param menu - A valid menu.
 * @param prefix - IDs of the submenu rows leading to `menu` (empty for the root).
 * @returns Each value item under its address.
 */
export function indexValueItems(
  menu: MenuDefinition,
  prefix: readonly string[] = [],
): ReadonlyMap<string, ValueMenuItem> {
  const items = new Map<string, ValueMenuItem>();
  for (const item of menu.items) {
    if (item.kind === "valueChoice" || item.kind === "numericRange") {
      items.set(menuAddress([...prefix, item.id]), item);
    } else if (item.kind === "submenu") {
      for (const [address, nested] of indexValueItems(item.menu, [...prefix, item.id])) {
        items.set(address, nested);
      }
    }
  }
  return items;
}
