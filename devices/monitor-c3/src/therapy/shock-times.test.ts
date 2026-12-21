import { describe, expect, it } from "vitest";

import { MAX_SHOCK_TIMES, withShockTime } from "./shock-times.js";

describe("the shock times of the mission", () => {
  it("C3-ECG-036 adds the time of a shock at the end", () => {
    expect(withShockTime([], 1000)).toEqual([1000]);
    expect(withShockTime([1000, 5000], 9000)).toEqual([1000, 5000, 9000]);
  });

  it("C3-ECG-036 keeps at most the number of times the waveform engine takes, dropping the oldest", () => {
    const full = Array.from({ length: MAX_SHOCK_TIMES }, (_unused, index) => index);

    const next = withShockTime(full, MAX_SHOCK_TIMES);

    expect(next).toHaveLength(MAX_SHOCK_TIMES);
    expect(next.at(0)).toBe(1);
    expect(next.at(-1)).toBe(MAX_SHOCK_TIMES);
  });

  it("C3-ECG-036 does not change the list it is given", () => {
    const before: readonly number[] = [1, 2];

    withShockTime(before, 3);

    expect(before).toEqual([1, 2]);
  });
});
