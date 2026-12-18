import { describe, expect, it } from "vitest";

import { assertMinimumQrsSpacing, createScheduleFromStreams } from "./event-stream.js";
import { codeOf } from "./schedule-helpers.test-support.js";

import type { BeatEvent } from "./beat-event.js";
import type { EventStream } from "./event-stream.js";

function stream(periodMs: number, startMs = 0, qrsMs = 90): EventStream {
  return {
    startMs,
    periodMs,
    minOffsetMs: 0,
    maxOffsetMs: 0,
    patternLength: 1,
    eventAt: (index: number): BeatEvent => ({
      at: startMs + index * periodMs,
      kind: "atrial",
      qrsMs,
      conducted: true,
      beatIndex: index,
    }),
  };
}

describe("assertMinimumQrsSpacing", () => {
  it("accepts QRS complexes exactly 200 ms apart", () => {
    expect(
      codeOf(() => {
        assertMinimumQrsSpacing([stream(200)]);
      }),
    ).toBeUndefined();
  });

  it("rejects QRS complexes 199 ms apart", () => {
    expect(
      codeOf(() => {
        assertMinimumQrsSpacing([stream(199)]);
      }),
    ).toBe("INVALID_TIMING");
  });

  it("rejects QRS complexes of two streams that are too close", () => {
    expect(
      codeOf(() => {
        assertMinimumQrsSpacing([stream(1000), stream(1000, 150)]);
      }),
    ).toBe("INVALID_TIMING");
  });

  it("ignores events without a QRS", () => {
    expect(
      codeOf(() => {
        assertMinimumQrsSpacing([stream(1000), stream(100, 50, 0)]);
      }),
    ).toBeUndefined();
  });

  it("accepts no streams at all", () => {
    expect(
      codeOf(() => {
        assertMinimumQrsSpacing([]);
      }),
    ).toBeUndefined();
  });
});

describe("createScheduleFromStreams", () => {
  it("merges the events of several streams in order of time", () => {
    const schedule = createScheduleFromStreams([stream(1000), stream(1000, 400)]);

    expect(schedule.beatsBetween(0, 3000).map((event) => event.at)).toEqual([
      0, 400, 1000, 1400, 2000, 2400,
    ]);
  });

  it("gives no events for no streams", () => {
    expect(createScheduleFromStreams([]).beatsBetween(0, 1000)).toEqual([]);
  });

  it("leaves out events before the start of a stream", () => {
    const schedule = createScheduleFromStreams([stream(1000, 5000)]);

    expect(schedule.beatsBetween(0, 5000)).toEqual([]);
    expect(schedule.beatsBetween(0, 5001).map((event) => event.at)).toEqual([5000]);
  });

  it("leaves out an event whose P wave lies before the start", () => {
    const early: EventStream = {
      ...stream(1000, 1000),
      eventAt: (index: number): BeatEvent => ({
        at: 1000 + index * 1000,
        kind: "sinus",
        qrsMs: 90,
        conducted: true,
        beatIndex: index,
        pWaveAt: 900 + index * 1000,
      }),
    };

    expect(
      createScheduleFromStreams([early])
        .beatsBetween(0, 3000)
        .map((event) => event.at),
    ).toEqual([2000]);
  });
});
