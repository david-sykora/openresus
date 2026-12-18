import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { createJoinRateLimiter, JOIN_ATTEMPT_LIMIT } from "./join-rate-limiter.js";

const ADDRESS = "203.0.113.9";

describe("createJoinRateLimiter", () => {
  it("blocks an address after 10 refused attempts in a minute", () => {
    const limiter = createJoinRateLimiter(createFakeClock(0));
    expect(JOIN_ATTEMPT_LIMIT).toBe(10);
    for (let attempt = 1; attempt <= 10; attempt += 1) {
      expect(limiter.isBlocked(ADDRESS)).toBe(false);
      limiter.countRefusal(ADDRESS);
    }
    expect(limiter.isBlocked(ADDRESS)).toBe(true);
  });

  it("reading the state counts nothing", () => {
    const limiter = createJoinRateLimiter(createFakeClock(0));
    for (let check = 0; check < 50; check += 1) {
      expect(limiter.isBlocked(ADDRESS)).toBe(false);
    }
  });

  it("counts each address on its own", () => {
    const limiter = createJoinRateLimiter(createFakeClock(0));
    for (let attempt = 0; attempt < 11; attempt += 1) {
      limiter.countRefusal(ADDRESS);
    }
    expect(limiter.isBlocked("203.0.113.10")).toBe(false);
  });

  it("starts a new window after one minute (59 999 ms is still the old one)", () => {
    const clock = createFakeClock(0);
    const limiter = createJoinRateLimiter(clock);
    for (let attempt = 0; attempt < 11; attempt += 1) {
      limiter.countRefusal(ADDRESS);
    }
    clock.advanceBy(59_999);
    expect(limiter.isBlocked(ADDRESS)).toBe(true);
    clock.advanceBy(1);
    expect(limiter.isBlocked(ADDRESS)).toBe(false);
  });
});
