import { describe, expect, it } from "vitest";

import { CAL_TEXT_GAP_PX } from "./field-layout.js";
import { ALARM_AREA, INFORMATION_AREA, LOWER_ROW, MENU_BAR, PERSON_ICON } from "./layout.js";
import { CONTROL_HEIGHT, CONTROL_WIDTH } from "./panel-layout.js";
import {
  AGE_BOX,
  BASELINE_FROM_TOP,
  CAL_BAR,
  CAL_TEXT_X,
  CELL_LEADS,
  CELL_WIDTH,
  COLUMN_SECONDS,
  GENDER_BOX,
  HEADER_ICON,
  LEAD_I_CELL,
  LEAD_LABEL,
  MESSAGE_TEXT,
  MRN_LABEL,
  NAME_LABEL,
  PX_PER_MV,
  REPORT_FILTER,
  RHYTHM_LEADS,
  ROW_SECONDS,
  SWEEP_PX_PER_S,
  TRACE_CELLS,
  VIEW_BOX,
  VIEW_TITLE,
  VIEW_TITLE_LINE,
  WAVE_FRAME,
  WAVE_FRAME_PX,
  keyBoxOfSlot,
  savedRowBox,
} from "./twelve-lead-layout.js";

import type { ScreenBox } from "./layout.js";

/** The first and last pixel column and row of a box, both inclusive, the way 10 writes `x a..b, y c..d`. */
function extent(box: ScreenBox): readonly [number, number, number, number] {
  return [box.left, box.top, box.left + box.width - 1, box.top + box.height - 1];
}

/** The inside of the frame: its box less the outline. */
const FRAME_INSIDE: ScreenBox = {
  left: WAVE_FRAME.left + WAVE_FRAME_PX,
  top: WAVE_FRAME.top + WAVE_FRAME_PX,
  width: WAVE_FRAME.width - 2 * WAVE_FRAME_PX,
  height: WAVE_FRAME.height - 2 * WAVE_FRAME_PX,
};

describe("MonitorB8 12-lead layout: the view (B8-L12-005, OQ-1300, OQ-1377)", () => {
  it("B8-L12-005 OQ-1377 VIEW_BOX is the full screen width, 1280 x 749 px from y 108 to 856", () => {
    expect(VIEW_BOX).toEqual({ left: 0, top: 108, width: 1280, height: 749 });
    expect(extent(VIEW_BOX)).toEqual([0, 108, 1279, 856]);
  });

  it("B8-L12-005 the view starts below the top strip and ends above the visible part of the lower row and the menu bar", () => {
    expect(VIEW_BOX.top).toBeGreaterThan(ALARM_AREA.top + ALARM_AREA.height - 1);
    expect(VIEW_BOX.top).toBeGreaterThan(INFORMATION_AREA.top + INFORMATION_AREA.height - 1);
    const bottom = VIEW_BOX.top + VIEW_BOX.height - 1;
    expect(bottom).toBe(856);
    expect(bottom).toBeLessThan(857);
    expect(bottom).toBeLessThan(LOWER_ROW.top + LOWER_ROW.height - 1);
    expect(bottom).toBeLessThan(MENU_BAR.top);
    expect(LOWER_ROW.top).toBeLessThan(bottom);
  });
});

describe("MonitorB8 12-lead layout: the key column (B8-L12-009)", () => {
  it("B8-L12-009 the nine keys are 158 x 58 px at x 8 with the tops round(163 + 77.5 s)", () => {
    const boxes = Array.from({ length: 9 }, (_unused, slot) => keyBoxOfSlot(slot));
    expect(boxes.map((box) => box.top)).toEqual([163, 241, 318, 396, 473, 551, 628, 706, 783]);
    for (const box of boxes) {
      expect([box.left, box.width, box.height]).toEqual([8, CONTROL_WIDTH, CONTROL_HEIGHT]);
    }
    expect([CONTROL_WIDTH, CONTROL_HEIGHT]).toEqual([158, 58]);
    expect(extent(keyBoxOfSlot(0))).toEqual([8, 163, 165, 220]);
  });

  it("B8-L12-009 the mean pitch is 77.5 px and the last key ends at y 840, 16 px above the end of the view", () => {
    const first = keyBoxOfSlot(0);
    const last = keyBoxOfSlot(8);
    expect((last.top - first.top) / 8).toBe(77.5);
    expect(last.top + last.height - 1).toBe(840);
    expect(VIEW_BOX.top + VIEW_BOX.height - 1 - (last.top + last.height - 1)).toBe(16);
  });

  it("B8-L12-009 no two keys overlap and every key lies inside the view", () => {
    for (let slot = 0; slot < 9; slot += 1) {
      const box = keyBoxOfSlot(slot);
      expect(box.left).toBeGreaterThanOrEqual(VIEW_BOX.left);
      expect(box.top + box.height).toBeLessThanOrEqual(VIEW_BOX.top + VIEW_BOX.height);
      if (slot > 0) {
        const above = keyBoxOfSlot(slot - 1);
        expect(box.top).toBeGreaterThan(above.top + above.height - 1);
      }
    }
  });
});

describe("MonitorB8 12-lead layout: title, header and frame (B8-L12-007, OQ-1488)", () => {
  it("B8-L12-007 the title has its left ink edge at x 15 (the text starts at x 14), capitals from y 118, over the line x 0..176, y 141..142", () => {
    expect(VIEW_TITLE).toEqual({ x: 14, capTop: 118 });
    expect(extent(VIEW_TITLE_LINE)).toEqual([0, 141, 176, 142]);
    expect(VIEW_TITLE_LINE.height).toBe(2);
  });

  it("B8-L12-007 the person icon is 16 x 18 px at x 205, y 135, and Name: and MRN: have their left ink edges at x 224 and 203 (the texts start at x 222 and 201), capitals from y 143 and 181", () => {
    expect(HEADER_ICON).toEqual({ left: 205, top: 135, width: 16, height: 18 });
    expect([HEADER_ICON.width, HEADER_ICON.height]).toEqual([
      PERSON_ICON.width,
      PERSON_ICON.height,
    ]);
    expect(NAME_LABEL).toEqual({ x: 222, capTop: 143 });
    expect(MRN_LABEL).toEqual({ x: 201, capTop: 181 });
  });

  it("B8-L12-007 OQ-1488 the message starts 310 px right of the frame's left edge, at x 506, capitals from y 161, between the two lines", () => {
    expect(MESSAGE_TEXT).toEqual({ x: 506, capTop: 161 });
    expect(MESSAGE_TEXT.x - WAVE_FRAME.left).toBe(310);
    expect(MESSAGE_TEXT.capTop).toBeGreaterThan(NAME_LABEL.capTop);
    expect(MESSAGE_TEXT.capTop).toBeLessThan(MRN_LABEL.capTop);
  });

  it("B8-L12-007 the frame is x 196..1254, y 281..839, 1 px wide, inside the view", () => {
    expect(extent(WAVE_FRAME)).toEqual([196, 281, 1254, 839]);
    expect(WAVE_FRAME_PX).toBe(1);
    expect(WAVE_FRAME.left).toBeGreaterThanOrEqual(VIEW_BOX.left);
    expect(WAVE_FRAME.top + WAVE_FRAME.height).toBeLessThanOrEqual(VIEW_BOX.top + VIEW_BOX.height);
  });
});

describe("MonitorB8 12-lead layout: the grid (B8-L12-008, OQ-1301, OQ-1490)", () => {
  it("B8-L12-008 the fifteen trace boxes: cells of 264 x 90 px from x 197, y 286, rhythm rows of 1056 x 90 px", () => {
    expect(TRACE_CELLS).toHaveLength(15);
    const cells = TRACE_CELLS.filter((cell) => cell.kind === "cell");
    const rhythm = TRACE_CELLS.filter((cell) => cell.kind === "rhythm");
    expect(cells).toHaveLength(12);
    expect(rhythm).toHaveLength(3);
    expect(cells.map((cell) => cell.box.left)).toEqual(
      Array.from({ length: 12 }, (_unused, index) => 197 + 264 * (index % 4)),
    );
    expect(cells.map((cell) => cell.box.top)).toEqual(
      Array.from({ length: 12 }, (_unused, index) => 286 + 90 * Math.floor(index / 4)),
    );
    for (const cell of cells) {
      expect([cell.box.width, cell.box.height]).toEqual([264, 90]);
    }
    expect(rhythm.map((cell) => [cell.box.left, cell.box.top])).toEqual([
      [197, 556],
      [197, 646],
      [197, 736],
    ]);
    for (const cell of rhythm) {
      expect([cell.box.width, cell.box.height]).toEqual([1056, 90]);
    }
    expect(CELL_WIDTH).toBe(264);
  });

  it("B8-L12-008 every trace box lies inside the inside of the frame, and the rows end at y 825", () => {
    for (const cell of TRACE_CELLS) {
      const [left, top, right, bottom] = extent(cell.box);
      const [innerLeft, innerTop, innerRight, innerBottom] = extent(FRAME_INSIDE);
      expect(left).toBeGreaterThanOrEqual(innerLeft);
      expect(top).toBeGreaterThanOrEqual(innerTop);
      expect(right).toBeLessThanOrEqual(innerRight);
      expect(bottom).toBeLessThanOrEqual(innerBottom);
    }
    expect(Math.max(...TRACE_CELLS.map((cell) => cell.box.top + cell.box.height - 1))).toBe(825);
    expect(FRAME_INSIDE.width - 4 * CELL_WIDTH).toBe(1);
  });

  it("B8-L12-008 the leads of the cells and of the rhythm rows keep their order", () => {
    expect(CELL_LEADS.map((row) => row.join(" "))).toEqual([
      "I aVR V1 V4",
      "II aVL V2 V5",
      "III aVF V3 V6",
    ]);
    expect(RHYTHM_LEADS).toEqual(["V1", "II", "V5"]);
    expect(LEAD_I_CELL.lead).toBe("I");
    expect(LEAD_I_CELL.box).toEqual(TRACE_CELLS[0]?.box);
  });

  it("B8-L12-008 the baseline is 64 px below the row top (y 350 in the first row) and 1 mV is 34 px", () => {
    expect(BASELINE_FROM_TOP).toBe(64);
    expect(PX_PER_MV).toBe(34);
    expect((TRACE_CELLS[0]?.box.top ?? 0) + BASELINE_FROM_TOP).toBe(350);
    expect(BASELINE_FROM_TOP).toBeLessThan(TRACE_CELLS[0]?.box.height ?? 0);
  });

  it("B8-L12-008 the lead label stands at cell left + 8, capitals from row top + 18", () => {
    expect(LEAD_LABEL).toEqual({ x: 8, capTop: 18 });
  });

  it("B8-L12-008 the 1 mV bar is 7 px wide at x 310..316 (frame left + 114) and its text starts `CAL_TEXT_GAP_PX` after it, at x 322 (the left ink edge measures about x 323, target 324)", () => {
    expect(CAL_BAR).toEqual({ x: 310, width: 7 });
    expect(CAL_BAR.x - WAVE_FRAME.left).toBe(114);
    expect(CAL_BAR.x + CAL_BAR.width - 1).toBe(316);
    expect(CAL_TEXT_X).toBe(CAL_BAR.x + CAL_BAR.width + CAL_TEXT_GAP_PX);
    expect(CAL_TEXT_X).toBe(322);
  });

  it("B8-L12-008 OQ-1490 a column is 2.5 s and a rhythm row 10 s at one speed, 264 / 2.5 = 105.6 px/s", () => {
    expect(COLUMN_SECONDS).toBe(2.5);
    expect(ROW_SECONDS).toBe(10);
    expect(SWEEP_PX_PER_S).toBeCloseTo(105.6, 9);
    for (const cell of TRACE_CELLS) {
      expect(cell.box.width / SWEEP_PX_PER_S).toBeCloseTo(cell.spanMs / 1000, 9);
    }
  });
});

describe("MonitorB8 12-lead layout: the report line and the panels (B8-L12-017, B8-L12-023, B8-L12-024)", () => {
  it("B8-L12-017 Diagnostic (0.56 - 150 Hz) is centred at x 725 inside the frame, capitals from y 815, 24 px above the frame's bottom line", () => {
    expect(REPORT_FILTER).toEqual({ centreX: 725, capTop: 815 });
    expect(WAVE_FRAME.top + WAVE_FRAME.height - 1 - REPORT_FILTER.capTop).toBe(24);
    expect(REPORT_FILTER.centreX).toBeGreaterThan(FRAME_INSIDE.left);
    expect(REPORT_FILTER.centreX).toBeLessThan(FRAME_INSIDE.left + FRAME_INSIDE.width);
    expect(REPORT_FILTER.capTop).toBeLessThan(FRAME_INSIDE.top + FRAME_INSIDE.height);
  });

  it("B8-L12-023 OQ-1491 the rows of Saved Reports are x 196..1253 (1058 px), 36 px high from y 163, at most 15 ending at y 702", () => {
    expect(savedRowBox(0)).toEqual({ left: 196, top: 163, width: 1058, height: 36 });
    expect(savedRowBox(14)).toEqual({ left: 196, top: 667, width: 1058, height: 36 });
    expect(extent(savedRowBox(14))[3]).toBe(702);
    expect(extent(savedRowBox(0))[2]).toBe(1253);
  });

  it("B8-L12-024 OQ-1488 Gender and Age stay at x 340, y 170 and 248, 158 x 58 px", () => {
    expect(GENDER_BOX).toEqual({ left: 340, top: 170, width: 158, height: 58 });
    expect(AGE_BOX).toEqual({ left: 340, top: 248, width: 158, height: 58 });
  });
});
