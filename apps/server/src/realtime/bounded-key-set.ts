/**
 * A set of text keys that remembers only the latest `limit` keys, which bounds the memory. A
 * `Set` iterates in insertion order, so the first key is the oldest and is dropped first.
 */
export class BoundedKeySet {
  private readonly keys = new Set<string>();

  /** @param limit - How many keys to remember. */
  constructor(private readonly limit: number) {}

  /**
   * @param key - The key.
   * @returns Whether the key is remembered.
   */
  has(key: string): boolean {
    return this.keys.has(key);
  }

  /**
   * Remembers a key and forgets the oldest one when there are more than `limit`.
   *
   * @param key - The key.
   */
  add(key: string): void {
    this.keys.add(key);
    if (this.keys.size > this.limit) {
      const oldest = this.keys.values().next();
      if (oldest.done !== true) {
        this.keys.delete(oldest.value);
      }
    }
  }
}
