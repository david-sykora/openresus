import { describe, expect, it } from "vitest";

import { bytesOf, latin1, utf16 } from "./metadata-fixtures.test-support.js";
import { MIN_RUN_LENGTH, printableRuns } from "./printable-runs.js";

describe("printableRuns", () => {
  it("finds 8-bit runs of at least the minimum length and drops shorter ones", () => {
    const bytes = bytesOf([1], latin1("Gizmo\tone"), [0, 2], latin1("abc"), [0xff], latin1(" x "));
    expect(MIN_RUN_LENGTH).toBe(4);
    expect(printableRuns(bytes)).toEqual(["Gizmo\tone"]);
  });

  it("finds UTF-16 runs in both byte orders and at odd offsets, once each", () => {
    // Read with the other byte order one byte later, UTF-16 text also yields its own tail
    // ("izmo"); that extra text is harmless for the scan.
    expect(printableRuns(bytesOf([7], utf16("Gizmo", true), [9]))).toContain("Gizmo");
    expect(printableRuns(bytesOf(utf16("Gizmo"), [9]))).toContain("Gizmo");
    const both = printableRuns(bytesOf(utf16("Gizmo", true), [0x01, 0x10], utf16("Gizmo")));
    expect(both.filter((run) => run === "Gizmo")).toHaveLength(1);
    expect(printableRuns(bytesOf(utf16("Großwerk")))).toContain("Großwerk");
  });

  it("returns nothing for data without text", () => {
    expect(printableRuns(Uint8Array.from([0, 1, 2, 0x80, 0x90, 0x10, 0x03]))).toEqual([]);
    expect(printableRuns(new Uint8Array())).toEqual([]);
  });
});
