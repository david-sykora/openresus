/**
 * Injected source of randomness. All domain code gets random numbers from an
 * `Rng` instead of `Math.random` (TS-40). Implementations are deterministic
 * for a given seed.
 *
 * Methods that validate their arguments throw a `KernelError`.
 */
export interface Rng {
  /**
   * Next uniformly distributed number in [0, 1).
   *
   * @returns A number `x` with `0 <= x < 1`.
   */
  next(): number;

  /**
   * Uniformly distributed integer in [minInclusive, maxInclusive].
   *
   * @param minInclusive - Smallest possible result, a safe integer.
   * @param maxInclusive - Largest possible result, a safe integer, not below
   *   `minInclusive`; the range holds at most 2^32 values.
   * @throws {KernelError} `INVALID_RANGE` for invalid bounds.
   */
  int(minInclusive: number, maxInclusive: number): number;

  /**
   * Uniformly distributed number in [min, max).
   *
   * @param min - Smallest possible result, finite.
   * @param max - Upper bound, finite and not below `min`. Returns `min` when
   *   both are equal.
   * @throws {KernelError} `INVALID_RANGE` for invalid bounds.
   */
  float(min: number, max: number): number;

  /**
   * Uniformly chosen element of `items`.
   *
   * @param items - Candidates; must not be empty.
   * @throws {KernelError} `EMPTY_CHOICE` when `items` is empty.
   */
  pick<TItem>(items: readonly TItem[]): TItem;

  /**
   * Returns `true` with the given probability. Always consumes one draw, also
   * for probabilities 0 and 1, so the stream stays aligned.
   *
   * @param probability - Number in [0, 1].
   * @throws {KernelError} `INVALID_RANGE` when outside [0, 1] or not a number.
   */
  chance(probability: number): boolean;

  /**
   * Derives an independent generator from this generator's seed and `label`.
   * The same label always gives the same stream; different labels give
   * different streams. Forking does not consume this generator's stream.
   *
   * @param label - Name of the sub-stream (for example `"waveform:ecg"`).
   * @returns A new generator.
   */
  fork(label: string): Rng;
}
