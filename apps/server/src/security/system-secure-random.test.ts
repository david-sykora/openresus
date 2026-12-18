import { describe, expect, it } from "vitest";

import { SessionIdSchema } from "@openresus/protocol";

import { systemSecureRandom } from "./system-secure-random.js";

// These tests check properties that hold for every draw (range, length, shape),
// so they are deterministic although the source is not.
const DRAWS = 500;

describe("systemSecureRandom", () => {
  it("draws integers from zero up to, but not including, the bound", () => {
    for (let draw = 0; draw < DRAWS; draw += 1) {
      const value = systemSecureRandom.int(31);
      expect(Number.isInteger(value)).toBe(true);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(31);
    }
  });

  it("always returns 0 for a bound of 1", () => {
    expect(systemSecureRandom.int(1)).toBe(0);
  });

  it("returns the number of bytes asked for", () => {
    expect(systemSecureRandom.bytes(32)).toHaveLength(32);
    expect(systemSecureRandom.bytes(1)).toHaveLength(1);
    expect(systemSecureRandom.bytes(32)).toBeInstanceOf(Uint8Array);
  });

  it("does not return the same bytes twice", () => {
    expect([...systemSecureRandom.bytes(32)]).not.toEqual([...systemSecureRandom.bytes(32)]);
  });

  it("returns version 4 UUIDs that are valid session ids", () => {
    const uuid = systemSecureRandom.uuid();
    expect(SessionIdSchema.safeParse(uuid).success).toBe(true);
    expect(uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u);
    expect(systemSecureRandom.uuid()).not.toBe(uuid);
  });
});
