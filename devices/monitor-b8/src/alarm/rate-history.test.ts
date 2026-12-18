import { describe, expect, it } from "vitest";

import { EMPTY_RATES, RATE_WINDOW_MS, averageRate, recordRates } from "./rate-history.js";

describe("MonitorB8 rate history: the 10 s average of HR and PR for Auto Limits (B8-ALM-191, OQ-1478)", () => {
  it("B8-ALM-191 OQ-1478 a rate that was steady for the whole window averages to itself", () => {
    const history = recordRates(EMPTY_RATES, 0, 80, 70);
    expect(averageRate(history, "hr", RATE_WINDOW_MS)).toBe(80);
    expect(averageRate(history, "pr", RATE_WINDOW_MS)).toBe(70);
  });

  it("B8-ALM-191 OQ-1478 a value that changed in the window counts for as long as it was displayed: 60 for 4 s and 100 for 6 s averages to 84", () => {
    let history = recordRates(EMPTY_RATES, 0, 60, undefined);
    history = recordRates(history, 4000, 100, undefined);
    expect(averageRate(history, "hr", 10_000)).toBe(84);
    expect(averageRate(history, "pr", 10_000)).toBeUndefined();
  });

  it("B8-ALM-191 OQ-1478 only the last 10 s count: a value that ended before the window is forgotten, at the edge of the window and a millisecond after", () => {
    let history = recordRates(EMPTY_RATES, 0, 60, undefined);
    history = recordRates(history, 5000, 100, undefined);
    expect(averageRate(history, "hr", 15_000)).toBe(100);
    expect(averageRate(history, "hr", 14_000)).toBe((60 * 1000 + 100 * 9000) / 10_000);
    expect(averageRate(history, "hr", 15_001)).toBe(100);
  });

  it("B8-ALM-191 OQ-1478 at the start (fewer than 10 s) the mean is that of the values available: 2 s of 90 then 2 s of 70 gives 80", () => {
    let history = recordRates(EMPTY_RATES, 1000, 90, undefined);
    history = recordRates(history, 3000, 70, undefined);
    expect(averageRate(history, "hr", 5000)).toBe(80);
  });

  it("B8-ALM-191 OQ-1478 dashes count for nothing, and a rate that shows dashes now has no average", () => {
    let history = recordRates(EMPTY_RATES, 0, 80, undefined);
    history = recordRates(history, 5000, undefined, undefined);
    expect(averageRate(history, "hr", 6000)).toBeUndefined();
    history = recordRates(history, 6000, 100, undefined);
    expect(averageRate(history, "hr", 10_000)).toBe((80 * 5000 + 100 * 4000) / 9000);
  });

  it("B8-ALM-191 OQ-1478 a value that changed at this very moment is the average (no time has passed), and an empty history has none", () => {
    const history = recordRates(EMPTY_RATES, 20_000, 120, undefined);
    expect(averageRate(history, "hr", 20_000)).toBe(120);
    const changed = recordRates(recordRates(EMPTY_RATES, 0, 80, undefined), 20_000, 120, undefined);
    expect(averageRate(changed, "hr", 20_000)).toBe(80);
    expect(averageRate(EMPTY_RATES, "hr", 0)).toBeUndefined();
  });

  it("B8-ALM-191 OQ-1478 a sample is added only when a rate changed, and the samples before the window are dropped except the one that holds the value at its start", () => {
    let history = recordRates(EMPTY_RATES, 0, 80, 70);
    expect(recordRates(history, 1000, 80, 70)).toBe(history);
    history = recordRates(history, 2000, 81, 70);
    history = recordRates(history, 30_000, 82, 70);
    expect(history.samples.map((sample) => sample.atMs)).toEqual([2000, 30_000]);
    history = recordRates(history, 31_000, 83, 70);
    expect(history.samples.map((sample) => sample.atMs)).toEqual([2000, 30_000, 31_000]);
    history = recordRates(history, 45_000, 84, 70);
    expect(history.samples.map((sample) => sample.atMs)).toEqual([31_000, 45_000]);
  });
});
