import { cleanup } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ECG12_PATIENT } from "../machine/ecg12-rig.test-support.js";
import { click, hold, profileWith } from "../machine/harness.test-support.js";
import { installCanvasStub, restoreCanvas } from "./canvas.test-support.js";
import { rectView, rectsIn, textOf, textsIn } from "./ecg12/ecg12-dom.test-support.js";
import { ECG12_CELLS, ECG12_MARK } from "./ecg12/ecg12-layout.js";
import { advanceScreen, ecg12Screen, openEcg12 } from "./ecg12/ecg12-screen-rig.test-support.js";
import { faceClass } from "./ScreenText.js";
import { SCREEN_THEME } from "./theme.js";
import { TEXT_STYLES, baselineOf } from "./typography.js";

import type { MonitoredScreen } from "./monitoring-screen-rig.test-support.js";

beforeEach(installCanvasStub);

afterEach(() => {
  cleanup();
  restoreCanvas();
});

/** A device with the preview open. */
function preview(options: Parameters<typeof ecg12Screen>[1] = {}): MonitoredScreen {
  const screen = ecg12Screen(ECG12_PATIENT, options);
  openEcg12(screen);
  return screen;
}

function cells(screen: MonitoredScreen): readonly Element[] {
  return [...screen.view.container.querySelectorAll('[data-testid="ecg12-cell"]')];
}

/** The mark of the `I` cell as the tests read it. */
interface MarkView {
  readonly height: number;
  readonly points: string;
}

/** The mark of the `I` cell as its height and the points of its line. */
function mark(screen: MonitoredScreen): MarkView {
  const element = screen.byId("ecg12-mark");
  return {
    height: Number(element.getAttribute("data-height")),
    points: element.querySelector("polyline")?.getAttribute("points") ?? "",
  };
}

describe("the grid of the diagnostic ECG", () => {
  it("C3-L12-009 lays out two columns of six cells of 318 x 53 px at x 1 and x 321, rows from y 73 with a pitch of 55", () => {
    const screen = preview();
    expect(cells(screen)).toHaveLength(12);
    cells(screen).forEach((cell, index) => {
      const rect = rectView(cell.querySelector("rect") ?? cell);
      expect(rect).toEqual({
        x: index < 6 ? 1 : 321,
        y: 73 + 55 * (index % 6),
        width: 318,
        height: 53,
        fill: SCREEN_THEME.inverted.background,
      });
    });
  });

  it("C3-L12-009 draws the frame, the dividers and the line at y 401 in separator under the cells and the strip y 402..405 in background", () => {
    const screen = preview();
    const base = rectView(screen.byId("ecg12-grid-base"));
    expect(base).toEqual({
      x: 0,
      y: 73,
      width: 640,
      height: 329,
      fill: SCREEN_THEME.inverted.separator,
    });
    const strip = rectView(screen.byId("ecg12-strip"));
    expect(strip).toEqual({
      x: 0,
      y: 402,
      width: 640,
      height: 4,
      fill: SCREEN_THEME.inverted.background,
    });
    const rows = cells(screen)
      .slice(0, 6)
      .map((cell) => rectView(cell.querySelector("rect") ?? cell));
    rows.slice(0, 5).forEach((row, index) => {
      expect(rows.at(index + 1)?.y).toBe(row.y + row.height + 2);
    });
    const left = rectView(cells(screen).at(0)?.querySelector("rect") ?? screen.byId("ecg12-grid"));
    const right = rectView(cells(screen).at(6)?.querySelector("rect") ?? screen.byId("ecg12-grid"));
    expect(left.x).toBe(1);
    expect(left.x + left.width + 2).toBe(right.x);
    expect(right.x + right.width).toBe(639);
  });

  it("C3-L12-009 keeps the separators of the parameter row: the columns and the 2 px line at y 71..72", () => {
    const screen = preview();
    const grid = rectsIn(screen.byId("ecg12-grid")).slice(0, 7);
    expect(grid.slice(0, 4).map((rect) => [rect.x, rect.y, rect.width, rect.height])).toEqual([
      [127, 25, 2, 46],
      [255, 25, 2, 46],
      [383, 25, 2, 46],
      [511, 25, 2, 46],
    ]);
    expect(grid.at(6)).toMatchObject({ x: 0, y: 71, width: 640, height: 2 });
  });

  it("C3-L12-010 names the leads I, II, III, aVR, aVL, aVF down the left column and V1 to V6 down the right, at x 3 and x 322 in ecg bold with capitals of 9 px", () => {
    const screen = preview();
    const expected = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
    expect(ECG12_CELLS.map((cell) => cell.lead)).toEqual(expected);
    cells(screen).forEach((cell, index) => {
      const [label] = textsIn(cell);
      expect(label).toMatchObject({
        content: expected.at(index),
        x: index < 6 ? 3 : 322,
        y: baselineOf(73 + 55 * (index % 6) + 4, "label"),
        fill: SCREEN_THEME.inverted.ecg,
        className: faceClass("bold"),
        size: TEXT_STYLES.label.sizePx,
      });
    });
  });

  it("C3-L12-010 prints no gain and no filter text in the cells", () => {
    const screen = preview();
    click(screen.harness, "soft1");
    click(screen.harness, "soft5");
    screen.refresh();
    const texts = cells(screen).flatMap((cell) => textsIn(cell).map((text) => text.content));
    expect(texts).toEqual(ECG12_CELLS.map((cell) => cell.lead));
    const grid = textsIn(screen.byId("ecg12-grid")).map((text) => text.content);
    expect(grid).toEqual([...ECG12_CELLS.map((cell) => cell.lead), "1mV"]);
  });

  it("C3-L12-011 draws the 1 mV mark in the I cell only: a 1 px line from x 5 to x 25, baseline at y 114, rising at x 10 and falling at x 20, 20 px high at gain x1", () => {
    const screen = preview();
    expect(screen.view.container.querySelectorAll('[data-testid="ecg12-mark"]')).toHaveLength(1);
    expect(mark(screen).height).toBe(20);
    expect(mark(screen).points).toBe("5,114.5 10.5,114.5 10.5,94.5 20.5,94.5 20.5,114.5 26,114.5");
    const label = textOf(screen.byId("ecg12-mark"), "1mV");
    expect(label).toMatchObject({
      x: ECG12_MARK.labelX,
      y: baselineOf(73 + 44, "unit"),
      fill: SCREEN_THEME.inverted.ecg,
    });
  });

  it("C3-L12-011 makes the mark 5, 10, 20 and 40 px high at the gains x0.25, x0.5, x1 and x2, and keeps it at the limits", () => {
    const screen = preview();
    const heights: number[] = [];
    for (const key of ["soft2", "soft2", "soft2", "soft1", "soft1", "soft1", "soft1"] as const) {
      click(screen.harness, key);
      screen.refresh();
      heights.push(mark(screen).height);
    }
    expect(heights).toEqual([10, 5, 5, 10, 20, 40, 40]);
    expect(mark(screen).points).toBe("5,114.5 10.5,114.5 10.5,74.5 20.5,74.5 20.5,114.5 26,114.5");
  });

  it("C3-L12-017 draws the light palette: white cells, lines #DEDBDE, black labels and mark", () => {
    const screen = preview({ setup: profileWith({ display: { colours: "default" } }) });
    expect(cells(screen).map((cell) => rectView(cell.querySelector("rect") ?? cell).fill)).toEqual(
      Array.from({ length: 12 }, () => "#FFFFFF"),
    );
    expect(rectView(screen.byId("ecg12-grid-base")).fill).toBe("#DEDBDE");
    expect(rectView(screen.byId("ecg12-strip")).fill).toBe("#FFFFFF");
    expect(textsIn(screen.byId("ecg12-grid")).every((text) => text.fill === "#000000")).toBe(true);
    expect(screen.byId("ecg12-mark").querySelector("polyline")?.getAttribute("stroke")).toBe(
      "#000000",
    );
  });

  it("C3-L12-017 switches to the other palette at once when Monitor is held for 3 s", () => {
    const screen = preview();
    expect(rectView(screen.byId("ecg12-grid-base")).fill).toBe("#3A5060");
    hold(screen.harness, "monitor", 3000);
    screen.refresh();
    expect(rectView(screen.byId("ecg12-grid-base")).fill).toBe("#DEDBDE");
    expect(screen.byId("ecg12-band").querySelector("rect")?.getAttribute("fill")).toBe("#0000A5");
    hold(screen.harness, "monitor", 3000);
    screen.refresh();
    expect(rectView(screen.byId("ecg12-grid-base")).fill).toBe("#3A5060");
    advanceScreen(screen, 100);
  });
});
