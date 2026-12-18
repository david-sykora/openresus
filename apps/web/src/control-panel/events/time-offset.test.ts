import { describe, expect, it } from "vitest";

import { NOW_CHOICE, resolveEntryTime } from "./time-offset.js";

import type { TimeChoice, TimeSelection } from "./time-offset.js";

function choice(selection: TimeSelection, customText = ""): TimeChoice {
  return { selection, customText };
}

/** The run started at session time 100 000 ms and it is 700 000 ms now: run time 10:00. */
const STARTED = 100_000;
const NOW = 700_000;

describe("resolveEntryTime: a running run", () => {
  it("sends no time for now, so the session stamps the command itself", () => {
    expect(resolveEntryTime(NOW_CHOICE, NOW, STARTED)).toEqual({
      kind: "ok",
      atMs: undefined,
      clamped: false,
    });
  });

  it.each([
    ["10s", 690_000],
    ["30s", 670_000],
    ["1min", 640_000],
  ] as const)("subtracts the offset %s from the current session time", (selection, atMs) => {
    expect(resolveEntryTime(choice(selection), NOW, STARTED)).toEqual({
      kind: "ok",
      atMs,
      clamped: false,
    });
  });

  it("keeps an offset that reaches exactly the start of the run, not clamped", () => {
    expect(resolveEntryTime(choice("1min"), STARTED + 60_000, STARTED)).toEqual({
      kind: "ok",
      atMs: STARTED,
      clamped: false,
    });
  });

  it("clamps an offset that reaches before the start of the run to the start and says so", () => {
    expect(resolveEntryTime(choice("1min"), STARTED + 59_999, STARTED)).toEqual({
      kind: "ok",
      atMs: STARTED,
      clamped: true,
    });
    expect(resolveEntryTime(choice("10s"), STARTED + 3_000, STARTED)).toEqual({
      kind: "ok",
      atMs: STARTED,
      clamped: true,
    });
  });

  it("uses whole milliseconds when the session clock has a fraction", () => {
    expect(resolveEntryTime(choice("10s"), NOW + 0.7, STARTED)).toMatchObject({ atMs: 690_000 });
  });
});

describe("resolveEntryTime: a typed run time", () => {
  it("turns a run time m:ss into the session time of that moment of the run", () => {
    expect(resolveEntryTime(choice("custom", "2:30"), NOW, STARTED)).toEqual({
      kind: "ok",
      atMs: STARTED + 150_000,
      clamped: false,
    });
  });

  it("accepts 0:00 and the current run time, and refuses one second more", () => {
    expect(resolveEntryTime(choice("custom", "0:00"), NOW, STARTED)).toMatchObject({
      kind: "ok",
      atMs: STARTED,
    });
    expect(resolveEntryTime(choice("custom", "10:00"), NOW, STARTED)).toMatchObject({
      kind: "ok",
      atMs: NOW,
    });
    expect(resolveEntryTime(choice("custom", "10:01"), NOW, STARTED)).toEqual({
      kind: "invalid",
      reason: "range",
    });
  });

  it("reports an empty field and a text that is not a run time", () => {
    expect(resolveEntryTime(choice("custom"), NOW, STARTED)).toEqual({
      kind: "invalid",
      reason: "empty",
    });
    expect(resolveEntryTime(choice("custom", "  "), NOW, STARTED)).toEqual({
      kind: "invalid",
      reason: "empty",
    });
    expect(resolveEntryTime(choice("custom", "abc"), NOW, STARTED)).toEqual({
      kind: "invalid",
      reason: "format",
    });
    expect(resolveEntryTime(choice("custom", "1:75"), NOW, STARTED)).toEqual({
      kind: "invalid",
      reason: "format",
    });
  });
});

describe("resolveEntryTime: preparation", () => {
  it("sends no time for now in preparation", () => {
    expect(resolveEntryTime(NOW_CHOICE, 5_000, null)).toEqual({
      kind: "ok",
      atMs: undefined,
      clamped: false,
    });
  });

  it("subtracts the offset from the session time in preparation", () => {
    expect(resolveEntryTime(choice("30s"), 50_000, null)).toEqual({
      kind: "ok",
      atMs: 20_000,
      clamped: false,
    });
  });

  it("clamps an offset at the session time 0 in preparation, without a clamp note", () => {
    expect(resolveEntryTime(choice("1min"), 20_000, null)).toEqual({
      kind: "ok",
      atMs: 0,
      clamped: false,
    });
    expect(resolveEntryTime(choice("10s"), 10_000, null)).toMatchObject({ atMs: 0 });
    expect(resolveEntryTime(choice("10s"), 10_001, null)).toMatchObject({ atMs: 1 });
  });

  it("has no typed run time in preparation, as there is no run time yet", () => {
    expect(resolveEntryTime(choice("custom", "0:00"), 20_000, null)).toEqual({
      kind: "invalid",
      reason: "preparation",
    });
  });
});
