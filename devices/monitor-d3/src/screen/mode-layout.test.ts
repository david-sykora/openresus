import { describe, expect, it } from "vitest";

import type { MonitorD3Mode } from "@openresus/protocol";

import { MAIN_BOTTOM, MAIN_TOP, boxOf } from "./layout.js";
import { PANEL_TOP, layoutOf } from "./mode-layout.js";

import type { Box } from "./layout.js";
import type { LayoutInput, MonitorPara, ScreenLayout, WaveKind } from "./mode-layout.js";

/** A layout input: a mode with the factory `Monitor Para.` off, wave 2 the pleth and no panel. */
function input(mode: MonitorD3Mode, rest: Partial<LayoutInput> = {}): LayoutInput {
  return { mode, monitorPara: "off", wave2: "pleth", panelOpen: false, ...rest };
}

/** The y ranges of the rows by id. */
function rowsOf(layout: ScreenLayout): readonly (readonly [string, number, number])[] {
  return layout.rows.map((row) => [row.id, row.box.top, row.box.bottom]);
}

/** The y ranges of the blocks by id with their x range. */
function blocksOf(
  layout: ScreenLayout,
): readonly (readonly [string, number, number, number, number])[] {
  return layout.blocks.map((block) => [
    block.id,
    block.box.left,
    block.box.right,
    block.box.top,
    block.box.bottom,
  ]);
}

/** A box as `left,top..right,bottom` for compact comparison. */
function text(box: Box): string {
  return `${String(box.left)}..${String(box.right)} x ${String(box.top)}..${String(box.bottom)}`;
}

/** The separators as text, sorted, so the order of the list does not matter. */
function separatorsOf(layout: ScreenLayout): readonly string[] {
  return layout.separators.map(text).sort();
}

describe("MonitorD3 layouts per mode", () => {
  it("D3-SCR-013 Monitor mode: rows y 47..175, 176..305, 306..424; blocks ecg 47..139, SpO2 x 535..688 and PR x 690..799 141..234, CO2 236..328, NIBP 330..424", () => {
    const layout = layoutOf(input("monitor"));
    expect(rowsOf(layout)).toEqual([
      ["wave1", 47, 175],
      ["wave2", 176, 305],
      ["wave3", 306, 424],
    ]);
    expect(blocksOf(layout)).toEqual([
      ["ecgBlock", 535, 799, 47, 139],
      ["spo2Block", 535, 688, 141, 234],
      ["prBlock", 690, 799, 141, 234],
      ["co2Block", 535, 799, 236, 328],
      ["nibpBlock", 535, 799, 330, 424],
    ]);
    expect(layout.window).toBeUndefined();
    expect(layout.coveredFrom).toBeUndefined();
  });

  it("D3-SCR-008 D3-SCR-009 D3-SCR-010 OQ-2413 Monitor mode separators: x 534 beside every block, the three horizontal lines of the blocks, x 689 between SpO2 and PR, y 425 across the full width", () => {
    expect(separatorsOf(layoutOf(input("monitor")))).toEqual(
      [
        "534..534 x 47..424",
        "535..799 x 140..140",
        "535..799 x 235..235",
        "535..799 x 329..329",
        "689..689 x 141..234",
        "0..799 x 425..425",
      ].sort(),
    );
  });

  it("D3-SCR-030 the label line of a row is 9 px below the row top, 8 px below the top of the auxiliary row", () => {
    const monitor = layoutOf(input("monitor"));
    expect(monitor.rows.map((row) => row.labelCapTop)).toEqual([56, 185, 315]);
    const aux = layoutOf(input("manual", { monitorPara: "co2" }));
    expect(aux.rows.map((row) => [row.id, row.labelCapTop])).toEqual([
      ["wave1", 56],
      ["auxWave", 338],
    ]);
  });

  it("D3-SCR-015 D3-SCR-016 Manual Defib and AED with an auxiliary parameter: wave1 and ecgBlock y 47..161, the therapy window y 163..328, the auxiliary row y 330..424", () => {
    for (const mode of ["manual", "aed"] as const) {
      const layout = layoutOf(input(mode, { monitorPara: "co2" }));
      expect(rowsOf(layout)).toEqual([
        ["wave1", 47, 161],
        ["auxWave", 330, 424],
      ]);
      expect(blocksOf(layout)).toEqual([
        ["ecgBlock", 535, 799, 47, 161],
        ["co2Block", 535, 799, 330, 424],
      ]);
      expect(layout.window).toEqual({ kind: "therapy", box: boxOf(0, 163, 799, 328) });
    }
  });

  it("D3-SCR-009 D3-SCR-015 OQ-2413 the separators with an auxiliary row: y 162 and y 329 across the parameter column, x 534 beside the ECG block and the auxiliary blocks, y 425 only x 534..799", () => {
    expect(separatorsOf(layoutOf(input("manual", { monitorPara: "co2" })))).toEqual(
      [
        "534..534 x 47..162",
        "535..799 x 162..162",
        "535..799 x 329..329",
        "534..534 x 330..424",
        "534..799 x 425..425",
      ].sort(),
    );
  });

  it.each([
    [
      "spo2",
      [
        ["spo2Block", 535, 688],
        ["prBlock", 690, 799],
      ],
    ],
    ["co2", [["co2Block", 535, 799]]],
    ["nibp", [["nibpBlock", 535, 799]]],
  ] as const)(
    "D3-SCR-016 Monitor Para. %s: the auxiliary blocks y 330..424",
    (para: MonitorPara, expected) => {
      const layout = layoutOf(input("manual", { monitorPara: para }));
      expect(blocksOf(layout).slice(1)).toEqual(
        expected.map(([id, left, right]) => [id, left, right, 330, 424]),
      );
      expect(layout.rows.map((row) => row.id)).toEqual(["wave1", "auxWave"]);
    },
  );

  it("D3-SCR-010 D3-SCR-016 the SpO2 and PR blocks of the auxiliary row are separated by x 689, y 330..424", () => {
    expect(separatorsOf(layoutOf(input("aed", { monitorPara: "spo2" })))).toContain(
      "689..689 x 330..424",
    );
    expect(separatorsOf(layoutOf(input("aed", { monitorPara: "co2" })))).not.toContain(
      "689..689 x 330..424",
    );
  });

  it("D3-SCR-017 Monitor Para. Off: no auxiliary row, wave1 and ecgBlock y 47..257, separator y 258, the therapy window y 259..424, no bottom separator", () => {
    for (const mode of ["manual", "aed"] as const) {
      const layout = layoutOf(input(mode));
      expect(rowsOf(layout)).toEqual([["wave1", 47, 257]]);
      expect(blocksOf(layout)).toEqual([["ecgBlock", 535, 799, 47, 257]]);
      expect(layout.window).toEqual({ kind: "therapy", box: boxOf(0, 259, 799, 424) });
      expect(separatorsOf(layout)).toEqual(["534..534 x 47..258", "535..799 x 258..258"].sort());
    }
  });

  it("D3-SCR-018 Pacer mode with the pleth: wave1 y 47..175, wave2 176..305, ecgBlock 47..190, separator 191, SpO2 and PR 192..305, separator 306, the pacer window y 307..424", () => {
    const layout = layoutOf(input("pacer"));
    expect(rowsOf(layout)).toEqual([
      ["wave1", 47, 175],
      ["wave2", 176, 305],
    ]);
    expect(blocksOf(layout)).toEqual([
      ["ecgBlock", 535, 799, 47, 190],
      ["spo2Block", 535, 688, 192, 305],
      ["prBlock", 690, 799, 192, 305],
    ]);
    expect(layout.window).toEqual({ kind: "pacer", box: boxOf(0, 307, 799, 424) });
    expect(separatorsOf(layout)).toEqual(
      [
        "534..534 x 47..306",
        "535..799 x 191..191",
        "689..689 x 192..305",
        "535..799 x 306..306",
      ].sort(),
    );
  });

  it.each([
    ["co2", ["ecgBlock", "co2Block"]],
    ["ecg2", ["ecgBlock"]],
    ["empty", ["ecgBlock"]],
  ] as const)(
    "D3-SCR-018 D3-ECG-245 Pacer mode with wave 2 %s: the blocks %j",
    (wave2: WaveKind, ids) => {
      expect(layoutOf(input("pacer", { wave2 })).blocks.map((block) => block.id)).toEqual(ids);
    },
  );

  it("D3-SCR-019 a panel or dialog open: Monitor and Pacer keep their layout and are covered from y 191", () => {
    for (const mode of ["monitor", "pacer"] as const) {
      const open = layoutOf(input(mode, { panelOpen: true }));
      const closed = layoutOf(input(mode));
      expect(open.rows).toEqual(closed.rows);
      expect(open.blocks).toEqual(closed.blocks);
      expect(open.window).toEqual(closed.window);
      expect(open.coveredFrom).toBe(PANEL_TOP);
      expect(PANEL_TOP).toBe(191);
    }
  });

  it("D3-SCR-019 OQ-2416 a panel or dialog open in Manual Defib and AED: no therapy window and no auxiliary row, wave1 and ecgBlock y 47..190; the layout returns when it closes", () => {
    for (const mode of ["manual", "aed"] as const) {
      for (const monitorPara of ["off", "co2", "spo2", "nibp"] as const) {
        const open = layoutOf(input(mode, { monitorPara, panelOpen: true }));
        expect(rowsOf(open)).toEqual([["wave1", 47, 190]]);
        expect(blocksOf(open)).toEqual([["ecgBlock", 535, 799, 47, 190]]);
        expect(open.window).toBeUndefined();
        expect(open.coveredFrom).toBe(191);
        const closed = layoutOf(input(mode, { monitorPara }));
        expect(closed.window?.kind).toBe("therapy");
        expect(closed.coveredFrom).toBeUndefined();
      }
    }
  });

  it("D3-SCR-009 D3-SCR-019 OQ-2413 the bottom separator with a panel open follows the layout without the panel", () => {
    expect(
      separatorsOf(layoutOf(input("manual", { monitorPara: "co2", panelOpen: true }))),
    ).toContain("534..799 x 425..425");
    expect(
      separatorsOf(layoutOf(input("manual", { panelOpen: true }))).filter((line) =>
        line.endsWith("x 425..425"),
      ),
    ).toEqual([]);
  });

  it("D3-SCR-013 every row spans the waveform area x 0..533 and every row and block stays inside the main area y 47..424", () => {
    for (const mode of ["monitor", "manual", "aed", "pacer"] as const) {
      for (const monitorPara of ["off", "co2", "spo2", "nibp"] as const) {
        const layout = layoutOf(input(mode, { monitorPara }));
        for (const row of layout.rows) {
          expect([row.box.left, row.box.right]).toEqual([0, 533]);
          expect(row.box.top).toBeGreaterThanOrEqual(MAIN_TOP);
          expect(row.box.bottom).toBeLessThanOrEqual(MAIN_BOTTOM);
        }
        for (const block of layout.blocks) {
          expect(block.box.top).toBeGreaterThanOrEqual(MAIN_TOP);
          expect(block.box.bottom).toBeLessThanOrEqual(MAIN_BOTTOM);
        }
      }
    }
  });
});
