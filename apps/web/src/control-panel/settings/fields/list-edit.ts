import type { JsonValue } from "../json-value.js";

/**
 * The items of a list field's value.
 *
 * @param value - The draft's value of a list field.
 * @returns The items; an empty list when the value is not a list (for example `null`).
 */
export function listItems(value: JsonValue | undefined): readonly JsonValue[] {
  return Array.isArray(value) ? value : [];
}

/**
 * Copies a list with one item replaced.
 *
 * @param items - The list.
 * @param index - Position of the item.
 * @param next - The new item.
 * @returns The new list.
 */
export function replaceAt(
  items: readonly JsonValue[],
  index: number,
  next: JsonValue,
): JsonValue[] {
  return items.map((item, position) => (position === index ? next : item));
}

/**
 * Copies a list without one item.
 *
 * @param items - The list.
 * @param index - Position of the item to remove.
 * @returns The new list.
 */
export function removeAt(items: readonly JsonValue[], index: number): JsonValue[] {
  return items.filter((_item, position) => position !== index);
}

/**
 * Copies a list with an item swapped with its neighbour.
 *
 * @param items - The list.
 * @param index - Position of the item to move.
 * @param delta - `-1` to move it up, `1` to move it down.
 * @returns The new list; the same items when the move would leave the list.
 */
export function moveItem(items: readonly JsonValue[], index: number, delta: -1 | 1): JsonValue[] {
  const target = index + delta;
  const moving = items.at(index);
  const neighbour = items.at(target);
  if (moving === undefined || neighbour === undefined || target < 0) {
    return [...items];
  }
  return items.map((item, position) => {
    if (position === index) {
      return neighbour;
    }
    return position === target ? moving : item;
  });
}
