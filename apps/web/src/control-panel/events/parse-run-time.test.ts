import { describe, expect, it } from "vitest";

import { parseRunTime } from "./parse-run-time.js";

describe("parseRunTime", () => {
  it.each([
    ["0:00", 0],
    ["0:01", 1_000],
    ["7:52", 472_000],
    ["07:52", 472_000],
    [" 7:52 ", 472_000],
    ["59:59", 3_599_000],
    ["60:00", 3_600_000],
    ["1:00:00", 3_600_000],
    ["1:02:03", 3_723_000],
  ])("reads the run time %j as %d ms", (text, expected) => {
    expect(parseRunTime(text)).toBe(expected);
  });

  it.each([
    "",
    "7",
    "7:5",
    "7:60",
    "7:052",
    "-1:00",
    "1:60:00",
    "1:00:60",
    "a:bc",
    "7.52",
    "1:2:3:4",
    "1234:00",
  ])("rejects %j as a run time", (text) => {
    expect(parseRunTime(text)).toBeUndefined();
  });
});
