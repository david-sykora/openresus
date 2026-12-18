import { describe, expect, it } from "vitest";

import { nextScreenEdge } from "./screen-tick.js";

describe("MonitorD3 screen tick", () => {
  it("D3-SCR-023 D3-SCR-051 the next edge is the next whole second of the clock when the switch-on was at a whole second", () => {
    expect(nextScreenEdge(0, 0, 0)).toBe(1000);
    expect(nextScreenEdge(999, 0, 0)).toBe(1000);
    expect(nextScreenEdge(1000, 0, 0)).toBe(2000);
    expect(nextScreenEdge(4400, 0, 0)).toBe(5000);
  });

  it("D3-SCR-051 the runtime has its own edges: the next whole second since the switch-on turn when that comes first", () => {
    expect(nextScreenEdge(5100, 4500, 0)).toBe(5500);
    expect(nextScreenEdge(5500, 4500, 0)).toBe(6000);
    expect(nextScreenEdge(5999, 4500, 0)).toBe(6000);
    expect(nextScreenEdge(6000, 4500, 0)).toBe(6500);
  });

  it("D3-SCR-023 the next edge is always after the time asked: a time on an edge gives the following edge", () => {
    for (const now of [0, 1, 499, 500, 501, 999, 1000, 123_456]) {
      for (const start of [0, 250, 500, 999]) {
        expect(nextScreenEdge(now, start, 0)).toBeGreaterThan(now);
        expect(nextScreenEdge(now, start, 0)).toBeLessThanOrEqual(now + 1000);
      }
    }
  });

  it("D3-SCR-023 D3-SET-060 the edge of the date and time is the whole second of the wall clock, which need not be one of the session clock", () => {
    const offset = Date.UTC(2026, 0, 1, 12, 0, 0, 114);
    expect(nextScreenEdge(0, 0, offset)).toBe(886);
    expect(nextScreenEdge(885, 0, offset)).toBe(886);
    expect(nextScreenEdge(886, 0, offset)).toBe(1000);
    expect(nextScreenEdge(1000, 0, offset)).toBe(1886);
  });

  it("D3-SCR-051 a time before the switch-on counts as the switch-on", () => {
    expect(nextScreenEdge(100, 400, 0)).toBe(1000);
  });
});
