/**
 * Most items one list of a file may have before the validator sees it (SI-04). The longest list
 * of `ScenarioFileSchema`, the phases, has at most 20; a list between the two limits still gets
 * the full list of problems from the validator.
 */
export const MAX_LIST_ITEMS = 50;

/**
 * Finds the first list that is longer than {@link MAX_LIST_ITEMS}. The validator reports several
 * problems for every item, so a list of tens of thousands of empty items would give hundreds of
 * thousands of problems; such a file is refused with one.
 *
 * @param value - A value without cycles and shared parts, as `readYamlSource` gives it.
 * @param path - The path of the value; the root has none.
 * @returns The keys and indices that lead to the list, `undefined` when no list is too long.
 */
export function findLongList(
  value: unknown,
  path: readonly string[] = [],
): readonly string[] | undefined {
  if (typeof value !== "object" || value === null) {
    return undefined;
  }
  if (Array.isArray(value) && value.length > MAX_LIST_ITEMS) {
    return path;
  }
  for (const [key, child] of Object.entries(value)) {
    const found = findLongList(child, [...path, key]);
    if (found !== undefined) {
      return found;
    }
  }
  return undefined;
}
