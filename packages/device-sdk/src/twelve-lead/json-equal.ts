function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sameArray(left: readonly unknown[], right: readonly unknown[]): boolean {
  return (
    left.length === right.length && left.every((item, index) => jsonEqual(item, right.at(index)))
  );
}

function sameRecord(
  left: Readonly<Record<string, unknown>>,
  right: Readonly<Record<string, unknown>>,
): boolean {
  const leftEntries = Object.entries(left);
  const rightEntries = new Map(Object.entries(right));
  return (
    leftEntries.length === rightEntries.size &&
    leftEntries.every(
      ([key, value]) => rightEntries.has(key) && jsonEqual(value, rightEntries.get(key)),
    )
  );
}

/**
 * Structural equality of two JSON values (numbers, strings, booleans, `null`, arrays and plain
 * objects): the test that merges consecutive identical inputs of the signal history, whose
 * patient snapshots arrive as new objects with the same content.
 *
 * @param left - The first value.
 * @param right - The second value.
 * @returns `true` when both have the same content; object key order does not matter.
 */
export function jsonEqual(left: unknown, right: unknown): boolean {
  if (Array.isArray(left)) {
    return Array.isArray(right) && sameArray(left, right);
  }
  if (isRecord(left)) {
    return isRecord(right) && sameRecord(left, right);
  }
  return Object.is(left, right);
}
