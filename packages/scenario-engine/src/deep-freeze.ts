/**
 * Freezes a value and everything reachable from it (plain objects and arrays), so a definition
 * can never be mutated by the engine or by a caller.
 *
 * @param value - The value to freeze.
 * @returns The same value, frozen.
 */
export function deepFreeze<TValue>(value: TValue): TValue {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    const children: readonly unknown[] = Object.values(value);
    for (const child of children) {
      deepFreeze(child);
    }
  }
  return value;
}
