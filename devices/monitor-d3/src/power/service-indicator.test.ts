import { describe, expect, it } from "vitest";

import { nextServiceEdge, serviceCrossLit, serviceFlashes } from "./service-indicator.js";

describe("MonitorD3 ledService", () => {
  it.each([
    ["absent", true, true, true],
    ["absent", true, false, false],
    ["absent", false, true, false],
    [0, true, true, false],
    [100, true, true, false],
  ] as const)(
    "D3-PWR-062 D3-SET-035 battery %s, mains %s, indicator setting %s: flashes %s",
    (battery, mains, setting, expected) => {
      expect(serviceFlashes(battery, mains, setting)).toBe(expected);
    },
  );

  it("D3-PWR-062 OQ-2402 the cross is red in the first half second from the start and unlit in the second", () => {
    expect([0, 499, 500, 999, 1000, 1500].map((ms) => serviceCrossLit(0, ms))).toEqual([
      true,
      true,
      false,
      false,
      true,
      false,
    ]);
    expect([2000, 2499, 2500].map((ms) => serviceCrossLit(2000, ms))).toEqual([true, true, false]);
  });

  it("D3-PWR-062 the next edge is the next multiple of 0.5 s from the start", () => {
    expect(nextServiceEdge(0, 0)).toBe(500);
    expect(nextServiceEdge(0, 499)).toBe(500);
    expect(nextServiceEdge(0, 500)).toBe(1000);
    expect(nextServiceEdge(700, 1199)).toBe(1200);
    expect(nextServiceEdge(700, 1200)).toBe(1700);
  });
});
