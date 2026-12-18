import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { VITAL_COALESCE_MS, createCoalescer } from "./coalesce.js";

describe("coalesce", () => {
  it("flushes the last target after idle time on the injected clock", () => {
    const clock = createFakeClock(0);
    const flushed: number[] = [];
    const coalescer = createCoalescer<number>(clock, VITAL_COALESCE_MS, (value) => {
      flushed.push(value);
    });
    coalescer.push(90);
    coalescer.push(85);
    coalescer.push(80);
    expect(flushed).toEqual([]);
    clock.advanceBy(VITAL_COALESCE_MS - 1);
    expect(flushed).toEqual([]);
    clock.advanceBy(1);
    expect(flushed).toEqual([80]);
  });

  it("cancel drops a pending flush", () => {
    const clock = createFakeClock(0);
    const flushed: number[] = [];
    const coalescer = createCoalescer<number>(clock, VITAL_COALESCE_MS, (value) => {
      flushed.push(value);
    });
    coalescer.push(70);
    coalescer.cancel();
    clock.advanceBy(VITAL_COALESCE_MS);
    expect(flushed).toEqual([]);
  });
});
