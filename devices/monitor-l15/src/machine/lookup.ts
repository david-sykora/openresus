/**
 * Makes a lookup table from a record that has an entry for every key of its
 * key type. Tables are read through {@link lookupEntry}, never by indexing a
 * record with a variable key.
 *
 * @param record - A record with one entry per key.
 * @returns The same entries as a read-only map.
 */
export function tableOf<TValue>(
  record: Readonly<Record<string, TValue>>,
): ReadonlyMap<string, TValue> {
  return new Map(Object.entries(record));
}

/**
 * Reads an entry of a table made with {@link tableOf}.
 *
 * @param table - The table.
 * @param key - A key the table was made for.
 * @returns The entry of the key.
 * @throws Error when the table has no entry for the key. The key types of the
 * callers make this impossible, so it signals a programming error.
 */
export function lookupEntry<TValue>(table: ReadonlyMap<string, TValue>, key: string): TValue {
  const entry = table.get(key);
  if (entry === undefined) {
    throw new Error(`The table has no entry for "${key}"`);
  }
  return entry;
}
