import { describe, expect, it } from "vitest";

import { RespirationSchema } from "./respiration.js";

describe("RespirationSchema", () => {
  it("accepts a seed and a start", () => {
    expect(RespirationSchema.parse({ seed: 7, startedAtMs: 12_000 })).toEqual({
      seed: 7,
      startedAtMs: 12_000,
    });
  });

  it("accepts the bounds of the seed and of the start", () => {
    expect(RespirationSchema.safeParse({ seed: 0, startedAtMs: 0 }).success).toBe(true);
    expect(RespirationSchema.safeParse({ seed: 4_294_967_295, startedAtMs: 0 }).success).toBe(true);
  });

  it.each([
    ["a negative seed", { seed: -1, startedAtMs: 0 }],
    ["a seed above 32 bits", { seed: 4_294_967_296, startedAtMs: 0 }],
    ["a fractional seed", { seed: 1.5, startedAtMs: 0 }],
    ["a negative start", { seed: 1, startedAtMs: -1 }],
    ["a fractional start", { seed: 1, startedAtMs: 0.5 }],
    ["a missing start", { seed: 1 }],
    ["a missing seed", { startedAtMs: 0 }],
    ["an unknown field", { seed: 1, startedAtMs: 0, rate: 12 }],
  ])("rejects %s", (_label, value) => {
    expect(RespirationSchema.safeParse(value).success).toBe(false);
  });
});
