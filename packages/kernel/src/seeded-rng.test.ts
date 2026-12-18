import { assert, integer, property } from "fast-check";
import { describe, expect, it } from "vitest";

import { KernelError } from "./kernel-error.js";
import { createSeededRng } from "./seeded-rng.js";

import type { KernelErrorCode } from "./kernel-error.js";
import type { Rng } from "./rng.js";

const UINT32 = 2 ** 32;

/** Fixed seed of the property runs, so a failure reproduces (TE-04). */
const PROPERTY_SEED = 20_261_108;

/** Cases per property (the fast-check default). */
const RUNS = 100;

function codeOf(action: () => unknown): KernelErrorCode | "not a KernelError" | undefined {
  try {
    action();
  } catch (error: unknown) {
    // The test inspects the thrown error; anything but a KernelError is reported as such.
    return error instanceof KernelError ? error.code : "not a KernelError";
  }
  return undefined;
}

function draw(rng: Rng, count: number): number[] {
  return Array.from({ length: count }, () => rng.next());
}

describe("createSeededRng mulberry32", () => {
  it("produces the reference mulberry32 sequence for seed 1", () => {
    // Golden values from the published mulberry32 reference implementation (value * 2^32).
    const expected = [2_693_262_067, 11_749_833, 2_265_367_787, 4_213_581_821, 4_159_151_403];

    expect(draw(createSeededRng(1), 5).map((value) => value * UINT32)).toEqual(expected);
  });

  it("produces the reference mulberry32 sequence for seed 12345", () => {
    const expected = [4_207_900_869, 1_317_490_944, 2_079_646_450];

    expect(draw(createSeededRng(12_345), 3).map((value) => value * UINT32)).toEqual(expected);
  });

  it("next() stays in [0, 1) over many draws", () => {
    for (const value of draw(createSeededRng(99), 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("reduces the seed modulo 2^32", () => {
    expect(draw(createSeededRng(UINT32 + 5), 4)).toEqual(draw(createSeededRng(5), 4));
    expect(draw(createSeededRng(-1), 4)).toEqual(draw(createSeededRng(UINT32 - 1), 4));
  });

  it("accepts seed 0", () => {
    expect(draw(createSeededRng(0), 3)).toHaveLength(3);
  });

  it("rejects seeds that are not finite integers", () => {
    for (const seed of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 1.5]) {
      expect(
        codeOf(() => createSeededRng(seed)),
        String(seed),
      ).toBe("INVALID_SEED");
    }
  });
});

describe("Rng determinism", () => {
  it("the same seed gives the same sequence", () => {
    expect(draw(createSeededRng(2024), 50)).toEqual(draw(createSeededRng(2024), 50));
  });

  it("different seeds give different sequences", () => {
    expect(draw(createSeededRng(1), 10)).not.toEqual(draw(createSeededRng(2), 10));
  });

  it("property: any seed reproduces its own sequence", () => {
    assert(
      property(integer({ min: -(2 ** 31), max: 2 ** 32 }), (seed) => {
        expect(draw(createSeededRng(seed), 8)).toEqual(draw(createSeededRng(seed), 8));
      }),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });
});

describe("Rng.int", () => {
  it("property: int stays within inclusive bounds", () => {
    assert(
      property(
        integer({ min: 0, max: 2 ** 32 - 1 }),
        integer({ min: -1000, max: 1000 }),
        integer({ min: 0, max: 5000 }),
        (seed, min, extent) => {
          const rng = createSeededRng(seed);
          const max = min + extent;
          for (let index = 0; index < 20; index += 1) {
            const value = rng.int(min, max);

            expect(Number.isInteger(value)).toBe(true);
            expect(value).toBeGreaterThanOrEqual(min);
            expect(value).toBeLessThanOrEqual(max);
          }
        },
      ),
      { seed: PROPERTY_SEED, numRuns: RUNS },
    );
  });

  it("int is uniform within bounds (every value hit, counts close to equal)", () => {
    const rng = createSeededRng(7);
    const counts = new Map<number, number>();
    const draws = 60_000;
    for (let index = 0; index < draws; index += 1) {
      const face = rng.int(1, 6);
      counts.set(face, (counts.get(face) ?? 0) + 1);
    }
    const expected = draws / 6;

    expect([...counts.keys()].sort()).toEqual([1, 2, 3, 4, 5, 6]);
    for (const count of counts.values()) {
      expect(Math.abs(count - expected)).toBeLessThan(expected * 0.05);
    }
  });

  it("int reaches both bounds", () => {
    const rng = createSeededRng(3);
    const seen = new Set<number>();
    for (let index = 0; index < 200; index += 1) {
      seen.add(rng.int(-2, 2));
    }

    expect([...seen].sort((left, right) => left - right)).toEqual([-2, -1, 0, 1, 2]);
  });

  it("int with equal bounds returns that value", () => {
    expect(createSeededRng(1).int(5, 5)).toBe(5);
    expect(createSeededRng(1).int(-3, -3)).toBe(-3);
  });

  it("int accepts a range of exactly 2^32 values and rejects one more", () => {
    expect(codeOf(() => createSeededRng(1).int(0, UINT32 - 1))).toBeUndefined();
    expect(codeOf(() => createSeededRng(1).int(0, UINT32))).toBe("INVALID_RANGE");
  });

  it("int rejects min greater than max and non-integer bounds", () => {
    const rng = createSeededRng(1);

    expect(codeOf(() => rng.int(2, 1))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.int(0.5, 3))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.int(0, 2.5))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.int(Number.NaN, 3))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.int(0, Number.POSITIVE_INFINITY))).toBe("INVALID_RANGE");
  });
});

describe("Rng.float", () => {
  it("float stays in [min, max)", () => {
    const rng = createSeededRng(11);
    for (let index = 0; index < 5000; index += 1) {
      const value = rng.float(-2.5, 7.5);

      expect(value).toBeGreaterThanOrEqual(-2.5);
      expect(value).toBeLessThan(7.5);
    }
  });

  it("float with equal bounds returns min", () => {
    expect(createSeededRng(1).float(4, 4)).toBe(4);
  });

  it("float rejects min greater than max and non-finite bounds", () => {
    const rng = createSeededRng(1);

    expect(codeOf(() => rng.float(2, 1))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.float(Number.NaN, 1))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.float(0, Number.POSITIVE_INFINITY))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.float(-Number.MAX_VALUE, Number.MAX_VALUE))).toBe("INVALID_RANGE");
  });
});

describe("Rng.pick", () => {
  it("pick returns elements of the list and eventually each of them", () => {
    const rng = createSeededRng(5);
    const items = ["a", "b", "c", "d"] as const;
    const seen = new Set<string>();
    for (let index = 0; index < 200; index += 1) {
      seen.add(rng.pick(items));
    }

    expect([...seen].sort()).toEqual(["a", "b", "c", "d"]);
  });

  it("pick from a single element returns it", () => {
    expect(createSeededRng(1).pick(["only"])).toBe("only");
  });

  it("pick can return undefined elements", () => {
    const items: readonly (number | undefined)[] = [undefined, undefined];
    const picked = createSeededRng(1).pick(items);

    expect(picked).toBeUndefined();
  });

  it("pick throws KernelError EMPTY_CHOICE on an empty list", () => {
    const rng = createSeededRng(1);

    expect(
      codeOf(() => {
        rng.pick([]);
      }),
    ).toBe("EMPTY_CHOICE");
  });

  it("pick is deterministic for a seed", () => {
    const items = [10, 20, 30, 40, 50];
    const first = createSeededRng(8);
    const second = createSeededRng(8);

    expect(Array.from({ length: 20 }, () => first.pick(items))).toEqual(
      Array.from({ length: 20 }, () => second.pick(items)),
    );
  });
});

describe("Rng.chance", () => {
  it("chance(0) is never true and chance(1) is always true", () => {
    const rng = createSeededRng(21);
    for (let index = 0; index < 1000; index += 1) {
      expect(rng.chance(0)).toBe(false);
      expect(rng.chance(1)).toBe(true);
    }
  });

  it("chance(0.25) is true about a quarter of the time", () => {
    const rng = createSeededRng(22);
    const draws = 40_000;
    let hits = 0;
    for (let index = 0; index < draws; index += 1) {
      if (rng.chance(0.25)) {
        hits += 1;
      }
    }

    expect(Math.abs(hits / draws - 0.25)).toBeLessThan(0.01);
  });

  it("chance always consumes exactly one draw", () => {
    const withChance = createSeededRng(30);
    const withNext = createSeededRng(30);

    withChance.chance(0);
    withChance.chance(1);
    withNext.next();
    withNext.next();

    expect(withChance.next()).toBe(withNext.next());
  });

  it("chance rejects probabilities outside [0, 1] and NaN", () => {
    const rng = createSeededRng(1);

    expect(codeOf(() => rng.chance(-0.001))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.chance(1.001))).toBe("INVALID_RANGE");
    expect(codeOf(() => rng.chance(Number.NaN))).toBe("INVALID_RANGE");
  });
});

describe("Rng.fork", () => {
  it("fork does not consume the parent stream", () => {
    const forked = createSeededRng(77);
    const untouched = createSeededRng(77);

    forked.fork("a");
    forked.fork("b");

    expect(draw(forked, 5)).toEqual(draw(untouched, 5));
  });

  it("fork derives from the seed, not from the current parent position", () => {
    const fresh = createSeededRng(77);
    const advanced = createSeededRng(77);
    draw(advanced, 100);

    expect(draw(advanced.fork("x"), 5)).toEqual(draw(fresh.fork("x"), 5));
  });

  it("the same label gives the same stream", () => {
    expect(draw(createSeededRng(4).fork("ecg"), 20)).toEqual(
      draw(createSeededRng(4).fork("ecg"), 20),
    );
  });

  it("different labels give different streams", () => {
    const parent = createSeededRng(4);
    const labels = ["ecg", "spo2", "etco2", "nibp", "noise", ""];
    const streams = labels.map((label) => JSON.stringify(draw(parent.fork(label), 6)));

    expect(new Set(streams).size).toBe(labels.length);
  });

  it("different parent seeds give different streams for the same label", () => {
    expect(draw(createSeededRng(1).fork("ecg"), 6)).not.toEqual(
      draw(createSeededRng(2).fork("ecg"), 6),
    );
  });

  it("a fork differs from its parent stream", () => {
    const parent = createSeededRng(9);

    expect(draw(parent.fork("child"), 6)).not.toEqual(draw(createSeededRng(9), 6));
  });

  it("forks of forks are deterministic and depend on the path", () => {
    const viaAB = createSeededRng(3).fork("a").fork("b");
    const viaAB2 = createSeededRng(3).fork("a").fork("b");
    const viaBA = createSeededRng(3).fork("b").fork("a");

    expect(draw(viaAB, 5)).toEqual(draw(viaAB2, 5));
    expect(draw(createSeededRng(3).fork("a").fork("b"), 5)).not.toEqual(draw(viaBA, 5));
  });

  it("a forked stream is a working Rng", () => {
    const child = createSeededRng(3).fork("child");

    expect(child.int(1, 1)).toBe(1);
    expect(child.next()).toBeLessThan(1);
  });
});
