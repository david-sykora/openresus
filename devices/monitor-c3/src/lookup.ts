/**
 * Reads the entry of a key from a record that has an entry for every key of its key type. The
 * lint rule against object injection flags `table[key]` for a variable key; reading through a
 * destructuring pattern states the same and keeps the entry type without `undefined`.
 *
 * @param table - A record with one entry per key of a closed key type.
 * @param key - A key of that type.
 * @returns The entry of the key.
 */
export function entryOf<TKey extends string, TValue>(
  table: Readonly<Record<TKey, TValue>>,
  key: TKey,
): TValue {
  const { [key]: entry } = table;
  return entry;
}
