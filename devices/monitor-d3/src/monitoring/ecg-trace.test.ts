import { describe, expect, it } from "vitest";

import { TRACE_KEPT_MS, invalidSpansIn, leadAt, withTrace } from "./ecg-trace.js";

import type { Trace } from "./ecg-trace.js";

describe("MonitorD3 ECG row history", () => {
  it("D3-ECG-027 a new lead continues from the sweep position: the entry holds from its time on, the old lead before", () => {
    let trace: Trace = withTrace([], "II", 0);
    trace = withTrace(trace, "III", 5000);
    expect(leadAt(trace, 4999)).toBe("II");
    expect(leadAt(trace, 5000)).toBe("III");
    expect(leadAt(trace, 9000)).toBe("III");
  });

  it("D3-ECG-027 a row whose source is not valid has the dashed line from the sweep position on, and the trace resumes there when it is valid again", () => {
    let trace: Trace = withTrace([], "II", 0);
    trace = withTrace(trace, undefined, 3000);
    trace = withTrace(trace, "II", 6000);
    expect(leadAt(trace, 2999)).toBe("II");
    expect(leadAt(trace, 3000)).toBeUndefined();
    expect(leadAt(trace, 5999)).toBeUndefined();
    expect(leadAt(trace, 6000)).toBe("II");
    expect(invalidSpansIn(trace, 0, 9000)).toEqual([[3000, 6000]]);
  });

  it("D3-ECG-027 the same lead appends nothing and a time before the history is the first entry", () => {
    const trace = withTrace([], "II", 1000);
    expect(withTrace(trace, "II", 2000)).toBe(trace);
    expect(leadAt(trace, 0)).toBe("II");
    expect(leadAt([], 0)).toBeUndefined();
  });

  it("D3-ECG-027 an empty history is dashed for the whole window and an invalid first entry is dashed before it", () => {
    expect(invalidSpansIn([], 100, 900)).toEqual([[100, 900]]);
    const trace = withTrace([], undefined, 500);
    expect(invalidSpansIn(trace, 0, 1000)).toEqual([[0, 1000]]);
    expect(invalidSpansIn(withTrace(trace, "II", 700), 0, 1000)).toEqual([[0, 700]]);
  });

  it("D3-ECG-027 a span is cut to the window", () => {
    const trace = withTrace(withTrace(withTrace([], "II", 0), undefined, 1000), "II", 4000);
    expect(invalidSpansIn(trace, 2000, 3000)).toEqual([[2000, 3000]]);
    expect(invalidSpansIn(trace, 3500, 6000)).toEqual([[3500, 4000]]);
    expect(invalidSpansIn(trace, 4000, 6000)).toEqual([]);
  });

  it("D3-ECG-027 entries older than the longest sweep are dropped except the one in force at the cut", () => {
    let trace: Trace = withTrace([], "II", 0);
    trace = withTrace(trace, "III", 10_000);
    trace = withTrace(trace, "I", 20_000);
    trace = withTrace(trace, "II", TRACE_KEPT_MS + 25_000);
    expect(trace.map((entry) => entry.atMs)).toEqual([20_000, TRACE_KEPT_MS + 25_000]);
    expect(leadAt(trace, TRACE_KEPT_MS + 24_999)).toBe("I");
  });
});
