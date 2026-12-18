import { fnv1a32 } from "./fnv1a.js";
import { KernelError } from "./kernel-error.js";

import type { Rng } from "./rng.js";

const UINT32_RANGE = 2 ** 32;
const MULBERRY_INCREMENT = 0x6d_2b_79_f5;
const SHIFT_FIRST = 15;
const SHIFT_SECOND = 7;
const SHIFT_THIRD = 14;
const MIX_FIRST = 1;
const MIX_SECOND = 61;

function invalidRange(message: string): KernelError {
  return new KernelError("INVALID_RANGE", message);
}

class SeededRng implements Rng {
  private state: number;

  constructor(private readonly seed: number) {
    this.state = seed;
  }

  next(): number {
    // mulberry32: 32-bit state, one increment and a few xor-multiply rounds per draw.
    this.state = (this.state + MULBERRY_INCREMENT) >>> 0;
    let mixed = Math.imul(this.state ^ (this.state >>> SHIFT_FIRST), MIX_FIRST | this.state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> SHIFT_SECOND), MIX_SECOND | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> SHIFT_THIRD)) >>> 0) / UINT32_RANGE;
  }

  int(minInclusive: number, maxInclusive: number): number {
    if (!Number.isSafeInteger(minInclusive) || !Number.isSafeInteger(maxInclusive)) {
      throw invalidRange(
        `int bounds must be safe integers, got ${String(minInclusive)} and ${String(maxInclusive)}`,
      );
    }
    const span = maxInclusive - minInclusive + 1;
    if (span < 1 || span > UINT32_RANGE) {
      throw invalidRange(
        `int range [${String(minInclusive)}, ${String(maxInclusive)}] must hold between 1 and 2^32 values`,
      );
    }
    return minInclusive + Math.floor(this.next() * span);
  }

  float(min: number, max: number): number {
    if (
      !Number.isFinite(min) ||
      !Number.isFinite(max) ||
      !Number.isFinite(max - min) ||
      max < min
    ) {
      throw invalidRange(
        `float bounds must be finite with min <= max, got ${String(min)} and ${String(max)}`,
      );
    }
    return min + this.next() * (max - min);
  }

  pick<TItem>(items: readonly TItem[]): TItem {
    if (items.length === 0) {
      throw new KernelError("EMPTY_CHOICE", "Cannot pick from an empty list");
    }
    const target = this.int(0, items.length - 1);
    for (const [index, item] of items.entries()) {
      if (index === target) {
        return item;
      }
    }
    // Unreachable: `target` is a valid index of a non-empty list.
    throw new KernelError("EMPTY_CHOICE", "Cannot pick from an empty list");
  }

  chance(probability: number): boolean {
    if (!(probability >= 0 && probability <= 1)) {
      throw invalidRange(`chance probability must be in [0, 1], got ${String(probability)}`);
    }
    return this.next() < probability;
  }

  fork(label: string): Rng {
    return new SeededRng(fnv1a32(this.seed, label));
  }
}

/**
 * Creates a deterministic generator (mulberry32) from a seed. The same seed
 * always gives the same sequence.
 *
 * @param seed - Finite integer; reduced modulo 2^32.
 * @returns A new generator.
 * @throws {KernelError} `INVALID_SEED` when `seed` is not a finite integer.
 */
export function createSeededRng(seed: number): Rng {
  if (!Number.isInteger(seed)) {
    throw new KernelError("INVALID_SEED", `Seed must be a finite integer, got ${String(seed)}`);
  }
  return new SeededRng(seed >>> 0);
}
