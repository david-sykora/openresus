import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";

/**
 * A random source for the session server of the end-to-end setup in which every
 * call is the first call of the same seeded stream.
 *
 * The server takes the seed of a new session from its random source. From one
 * running stream that is the n-th draw, where n is the number of sessions the
 * process created before, so the seed (and with it the beats and the noise of
 * every waveform) would depend on the order and the number of the tests. Here the seed of a session
 * depends on nothing but `seed`.
 *
 * @param seed - Seed of the stream whose first draws every call returns.
 * @returns The random source.
 */
export function createFirstDrawRng(seed: number): Rng {
  const first = (): Rng => createSeededRng(seed);
  return {
    next: (): number => first().next(),
    int: (minInclusive: number, maxInclusive: number): number =>
      first().int(minInclusive, maxInclusive),
    float: (min: number, max: number): number => first().float(min, max),
    pick: <TItem>(items: readonly TItem[]): TItem => first().pick(items),
    chance: (probability: number): boolean => first().chance(probability),
    fork: (label: string): Rng => first().fork(label),
  };
}
