import { describe, expect, it } from "vitest";

import { WAVEFORM_AREA, boxOf } from "./layout.js";
import { separatorsOf } from "./separator-grid.js";

import type { ScreenBox } from "./layout.js";
import type { SeparatorId } from "./separator-grid.js";

/** The box of a line of the grid. */
function boxById(panelOpen: boolean, id: SeparatorId): ScreenBox | undefined {
  return separatorsOf(panelOpen).find((segment) => segment.id === id)?.box;
}

describe("MonitorB8 separator grid", () => {
  it("B8-SCR-009 B8-SCR-046 the grid has eight lines at the rows and columns of the specification, both ends inclusive", () => {
    expect(separatorsOf(false).map((segment) => [segment.id, segment.box])).toEqual([
      ["h1", boxOf(960, 107, 1277, 108)],
      ["h2", boxOf(960, 320, 1277, 321)],
      ["h3", boxOf(960, 532, 1277, 533)],
      ["h4", boxOf(6, 745, 1277, 746)],
      ["v1", boxOf(960, 107, 961, 955)],
      ["v2", boxOf(324, 745, 325, 955)],
      ["v3", boxOf(642, 745, 643, 955)],
      ["v4", boxOf(6, 745, 7, 955)],
    ]);
  });

  it("B8-SCR-009 every line is 2 px thick", () => {
    for (const { id, box } of separatorsOf(false)) {
      expect(id.startsWith("h") ? box.height : box.width).toBe(2);
    }
  });

  it("B8-SCR-009 there is no line at the right edge of the column: no segment reaches x 1278 and no vertical line stands right of x 961", () => {
    for (const { box } of separatorsOf(false)) {
      expect(box.left + box.width - 1).toBeLessThanOrEqual(1277);
    }
    const rightmostVertical = Math.max(
      ...separatorsOf(false)
        .filter((segment) => segment.id.startsWith("v"))
        .map((segment) => segment.box.left + segment.box.width - 1),
    );
    expect(rightmostVertical).toBe(961);
  });

  it("B8-SCR-009 OQ-1367 there is no horizontal line below y 746: nothing is drawn above the menu bar at y 954..955", () => {
    const horizontalBottoms = separatorsOf(false)
      .filter((segment) => segment.id.startsWith("h"))
      .map((segment) => segment.box.top + segment.box.height - 1);
    expect(Math.max(...horizontalBottoms)).toBe(746);
    for (const { box } of separatorsOf(false)) {
      expect(box.top + box.height - 1).toBeLessThanOrEqual(955);
    }
  });

  it("B8-SCR-009 no line crosses the waveform area above y 745: every segment left of x 959 starts at y 745 or lower", () => {
    for (const { box } of separatorsOf(false)) {
      if (box.left < 959) {
        expect(box.top).toBeGreaterThanOrEqual(745);
      }
    }
    expect(WAVEFORM_AREA.top + WAVEFORM_AREA.height - 1).toBe(745);
  });

  it("B8-SCR-009 B8-SCR-047 while a menu panel is open V2 and V4 are not drawn and H4 starts at x 642", () => {
    expect(separatorsOf(true).map((segment) => segment.id)).toEqual([
      "h1",
      "h2",
      "h3",
      "h4",
      "v1",
      "v3",
    ]);
    expect(boxById(true, "h4")).toEqual(boxOf(642, 745, 1277, 746));
    expect(boxById(true, "v2")).toBeUndefined();
    expect(boxById(true, "v4")).toBeUndefined();
    // The lines right of the panel do not change.
    expect(boxById(true, "v3")).toEqual(boxById(false, "v3"));
    expect(boxById(true, "h1")).toEqual(boxById(false, "h1"));
  });
});
