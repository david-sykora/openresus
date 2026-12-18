import { describe, expect, it } from "vitest";

import { TIMELINE_KEEP_MS, TRACE_START_MS, appendSegment, segmentAt } from "./timeline.js";

import type { TraceSegment } from "./state.js";

const II_X1: TraceSegment = { fromMs: 0, source: "II", sizeIndex: 2 };

describe("trace timeline", () => {
  it("L15-ECG-002 starts a new lead 0.4 s after the press", () => {
    expect(TRACE_START_MS).toBe(400);
    const timeline = appendSegment(
      [II_X1],
      { fromMs: 5400, source: "paddles", sizeIndex: 2 },
      5000,
    );
    expect(segmentAt(timeline, 5399)?.source).toBe("II");
    expect(segmentAt(timeline, 5400)?.source).toBe("paddles");
  });

  it("L15-ECG-003 applies a new size to the part drawn from then on only", () => {
    const timeline = appendSegment([II_X1], { fromMs: 3000, source: "II", sizeIndex: 4 }, 3000);
    expect(segmentAt(timeline, 2999)?.sizeIndex).toBe(2);
    expect(segmentAt(timeline, 3000)?.sizeIndex).toBe(4);
  });

  it("L15-ECG-002 replaces a change that has not started yet when a newer one is made", () => {
    const first = appendSegment([II_X1], { fromMs: 5400, source: "paddles", sizeIndex: 2 }, 5000);
    const second = appendSegment(first, { fromMs: 5500, source: "I", sizeIndex: 2 }, 5100);
    expect(second.map((segment) => segment.source)).toEqual(["II", "paddles", "I"]);
    const quick = appendSegment(first, { fromMs: 5300, source: "I", sizeIndex: 2 }, 5100);
    expect(quick.map((segment) => segment.source)).toEqual(["II", "I"]);
  });

  it("L15-ECG-002 drops segments that no part of the display needs any more", () => {
    let timeline: readonly TraceSegment[] = [II_X1];
    for (let step = 1; step <= 5; step += 1) {
      timeline = appendSegment(
        timeline,
        { fromMs: step * TIMELINE_KEEP_MS, source: step % 2 === 0 ? "II" : "I", sizeIndex: 2 },
        step * TIMELINE_KEEP_MS,
      );
    }
    expect(timeline.length).toBeLessThanOrEqual(3);
    expect(segmentAt(timeline, 5 * TIMELINE_KEEP_MS)?.source).toBe("I");
  });

  it("L15-ECG-002 gives the first segment for a time before it", () => {
    expect(segmentAt([{ ...II_X1, fromMs: 1000 }], 0)?.source).toBe("II");
  });
});
