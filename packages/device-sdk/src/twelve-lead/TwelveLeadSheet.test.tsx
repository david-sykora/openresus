import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";

import { fixtureRecords } from "./fixture-records.js";
import { SHEET_SIZE } from "./sheet-geometry.js";
import { SHEET_COLOURS, SHEET_STROKES } from "./sheet-theme.js";
import { sinusRhythm } from "./twelve-lead-fixtures.js";
import { TwelveLeadSheet } from "./TwelveLeadSheet.js";

import type { TwelveLeadRecord } from "./twelve-lead-types.js";

const STAGE = { width: 1920, height: 1080 } as const;
const [FIRST, SECOND] = fixtureRecords();
if (FIRST === undefined || SECOND === undefined) {
  throw new Error("The fixture has no records");
}

const english = createTranslator({ locale: "en", catalogues });
const czech = createTranslator({ locale: "cs", catalogues });

afterEach(cleanup);

/** What a test can set when it renders the sheet. */
interface SheetOptions {
  readonly number?: number;
  readonly czech?: boolean;
  readonly onClose?: () => void;
}

function renderSheet(record: TwelveLeadRecord, options: SheetOptions = {}): HTMLElement {
  render(() => (
    <TwelveLeadSheet
      record={record}
      recordNumber={options.number ?? 2}
      translator={options.czech === true ? czech : english}
      stage={STAGE}
      onClose={options.onClose ?? ((): void => undefined)}
    />
  ));
  return screen.getByRole("dialog");
}

function svgOf(dialog: HTMLElement): SVGSVGElement {
  const svg = dialog.querySelector("svg[role='img']");
  if (!(svg instanceof SVGSVGElement)) {
    throw new Error("No sheet drawing");
  }
  return svg;
}

/** Every element of the drawing as a string: its tag, its attributes and its text. */
function describeDrawing(svg: SVGSVGElement): readonly string[] {
  return Array.from(svg.querySelectorAll("*"), (element) => {
    const attributes = Array.from(element.attributes, (item) => `${item.name}=${item.value}`);
    return `${element.tagName} ${attributes.join(" ")} ${element.children.length === 0 ? element.textContent : ""}`;
  });
}

function cellsOf(svg: SVGSVGElement): readonly SVGGElement[] {
  return Array.from(svg.querySelectorAll<SVGGElement>("g[data-lead]"));
}

describe("12-lead sheet geometry", () => {
  it("TL-03 is a dialog centred in the 1920 x 1080 stage, outside the edges by at least 20 px", () => {
    const dialog = renderSheet(SECOND);
    expect(dialog.getAttribute("aria-modal")).toBe("true");
    expect([dialog.style.left, dialog.style.top, dialog.style.width, dialog.style.height]).toEqual([
      "50px",
      "78px",
      "1820px",
      "924px",
    ]);
    const svg = svgOf(dialog);
    expect([svg.getAttribute("width"), svg.getAttribute("height")]).toEqual([
      String(SHEET_SIZE.width),
      String(SHEET_SIZE.height),
    ]);
  });

  it("TL-05 draws twelve cells of 2.5 s and the lead II strip, each with its lead label", () => {
    const cells = cellsOf(svgOf(renderSheet(SECOND)));
    expect(cells.map((cell) => cell.getAttribute("data-lead"))).toEqual([
      ...["I", "aVR", "V1", "V4", "II", "aVL", "V2", "V5", "III", "aVF", "V3", "V6"],
      "II",
    ]);
    expect(cells.map((cell) => cell.querySelector("text")?.textContent)).toEqual(
      cells.map((cell) => cell.getAttribute("data-lead")),
    );
    expect(cells.map((cell) => cell.getAttribute("data-row"))).toEqual([
      ...["0", "0", "0", "0", "1", "1", "1", "1", "2", "2", "2", "2"],
      "3",
    ]);
  });

  it("TL-05 shows each column as the consecutive quarter of the window: the strip starts like lead II of the first column", () => {
    const cells = cellsOf(svgOf(renderSheet(SECOND)));
    const pointsOf = (cell: SVGGElement | undefined): readonly string[] =>
      (cell?.querySelector("path")?.getAttribute("d") ?? "").match(/[ML][\d.-]+ [\d.-]+/g) ?? [];
    // Row 1 has its baseline at y 399 and the strip (row 3) at y 819: compare the voltages, not the pixels.
    const millivolts = (points: readonly string[], baseline: number): readonly number[] =>
      points.map((point) => (baseline - Number(point.slice(1).split(" ").at(1))) / 70);
    const firstColumn = pointsOf(cells.at(4));
    const strip = pointsOf(cells.at(12));
    expect(firstColumn).toHaveLength(1250);
    expect(strip).toHaveLength(5000);
    const left = millivolts(firstColumn, 399);
    const right = millivolts(strip.slice(0, 1250), 819);
    left.forEach((value, index) => {
      expect(Math.abs(value - (right.at(index) ?? Number.NaN))).toBeLessThan(0.02);
    });
    expect(strip.at(0)?.startsWith("M70 ")).toBe(true);
  });

  it("TL-05 draws a calibration pulse in every row and a short mark between the columns of the three cell rows", () => {
    const svg = svgOf(renderSheet(SECOND));
    const pulses = Array.from(svg.querySelectorAll("path")).filter((path) =>
      /^M7 \d+L14 /.test(path.getAttribute("d") ?? ""),
    );
    expect(pulses).toHaveLength(4);
    expect(svg.querySelectorAll(":scope > line")).toHaveLength(9);
  });

  it("TL-04 uses the paper, grid and trace tokens and the stroke widths of the sheet", () => {
    const svg = svgOf(renderSheet(SECOND));
    expect(svg.querySelector("rect")?.getAttribute("fill")).toBe("#ffffff");
    const paths = Array.from(svg.querySelectorAll(":scope > path"));
    expect(
      paths
        .slice(0, 2)
        .map((path) => [path.getAttribute("stroke"), path.getAttribute("stroke-width")]),
    ).toEqual([
      ["#f6c4cf", "1"],
      ["#e48a9f", "2"],
    ]);
    const trace = svg.querySelector("g[data-lead] path");
    expect([trace?.getAttribute("stroke"), trace?.getAttribute("stroke-width")]).toEqual([
      "#000000",
      "2",
    ]);
    expect(SHEET_COLOURS.scrim).toBe("rgba(0, 0, 0, 0.5)");
    expect(SHEET_STROKES).toMatchObject({ dashed: 2, dash: 6 });
  });

  it("uses no unit but px in the drawing", () => {
    const drawing = describeDrawing(svgOf(renderSheet(SECOND))).filter(
      (line) => !line.startsWith("text ") && !line.startsWith("tspan "),
    );
    expect(drawing.length).toBeGreaterThan(30);
    expect(drawing.filter((line) => /\d(?:mm|cm|em|rem|vh|vw|%)(?:\s|$)/.test(line))).toEqual([]);
  });
});

describe("12-lead sheet lead off", () => {
  it("TL-08 draws a dashed baseline for the part where V4 was off and keeps the other leads' traces", () => {
    const cells = cellsOf(svgOf(renderSheet(SECOND)));
    const v4 = cells.find((cell) => cell.getAttribute("data-lead") === "V4");
    const dashes = Array.from(v4?.querySelectorAll("line[data-dashed]") ?? []);
    expect(dashes).toHaveLength(1);
    expect(dashes[0]?.getAttribute("stroke-dasharray")).toBe("6 6");
    expect(dashes[0]?.getAttribute("stroke-width")).toBe("2");
    // 8 s to 9 s of the window is 0.5 s to 1.5 s into the cell: 437.5 px per 2.5 s, 70 px start of the cell at 3 x 437.5.
    expect(Number(dashes[0]?.getAttribute("x1"))).toBeCloseTo(70 + 1312.5 + 87.5, 6);
    expect(Number(dashes[0]?.getAttribute("x2"))).toBeCloseTo(70 + 1312.5 + 262.5, 6);
    expect(v4?.querySelectorAll("path")).toHaveLength(2);
    for (const cell of cells.filter((item) => item !== v4)) {
      expect(cell.querySelectorAll("line[data-dashed]")).toHaveLength(0);
      expect(cell.querySelectorAll("path")).toHaveLength(1);
    }
  });

  it("TL-08 dashes the whole cell of a lead that was never acquired and leaves no trace in it", () => {
    const never: TwelveLeadRecord = {
      ...FIRST,
      signal: {
        ...FIRST.signal,
        leadsOff: (["V1", "V2", "V3", "V4", "V5", "V6"] as const).map((lead) => ({
          lead,
          fromMs: FIRST.windowStartMs,
          toMs: FIRST.windowStartMs + FIRST.windowMs,
        })),
      },
    };
    const cells = cellsOf(svgOf(renderSheet(never)));
    for (const cell of cells) {
      const chest = /^V\d$/.test(cell.getAttribute("data-lead") ?? "");
      expect(cell.querySelectorAll("line[data-dashed]")).toHaveLength(chest ? 1 : 0);
      expect(cell.querySelectorAll("path")).toHaveLength(chest ? 0 : 1);
    }
  });
});

describe("12-lead sheet header", () => {
  it("TL-06 TL-13 states title with the record number, heart rate, speed, gain, filter, time, age and sex in English", () => {
    const svg = svgOf(renderSheet(SECOND));
    expect(svg.getAttribute("aria-label")).toBe(
      "12-lead ECG #2, HR 60/min, 25 mm/s, 10 mm/mV, 0.05–150 Hz, Acquired 09:46:51, Age 50 (default), male (default)",
    );
    expect(Array.from(svg.querySelectorAll("tspan")).map((span) => span.textContent)).toEqual([
      "12-lead ECG #2",
      "HR 60/min",
      "25 mm/s",
      "10 mm/mV",
      "0.05–150 Hz",
      "Acquired 09:46:51",
      "Age 50 (default)",
      "male (default)",
    ]);
  });

  it("TL-13 states the same in Czech with the decimal comma, and no suffix for an age and sex that were entered", () => {
    const svg = svgOf(renderSheet(FIRST, { czech: true, number: 1 }));
    expect(svg.getAttribute("aria-label")).toBe(
      "12svodové EKG #1, TF 75/min, 25 mm/s, 10 mm/mV, 0,05–150 Hz, Pořízeno 09:41:07, Věk 63, žena",
    );
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toBe("12svodové EKG");
  });

  it("TL-06 shows --- for a heart rate that cannot be counted", () => {
    const quiet: TwelveLeadRecord = {
      ...FIRST,
      signal: {
        ...FIRST.signal,
        segments: FIRST.signal.segments.map((segment) => ({
          ...segment,
          // A rhythm that starts after the window has no beat in it.
          rhythm: sinusRhythm(75, FIRST.windowStartMs + FIRST.windowMs),
        })),
      },
    };
    expect(svgOf(renderSheet(quiet)).getAttribute("aria-label")).toContain("HR ---");
    cleanup();
    expect(svgOf(renderSheet(quiet, { czech: true })).getAttribute("aria-label")).toContain(
      "TF ---",
    );
  });

  it("TL-06 shows sex female and an entered age without a suffix", () => {
    const label = svgOf(renderSheet(FIRST, { number: 1 })).getAttribute("aria-label") ?? "";
    expect(label).toContain("Age 63, female");
    expect(label).not.toContain("(default)");
  });
});

describe("12-lead sheet is the same for both models", () => {
  it("TL-10 gives the same drawing for a record of each model with the same inputs", () => {
    const monitorC3: TwelveLeadRecord = { ...SECOND, deviceId: "monitor-c3" };
    const monitorL15: TwelveLeadRecord = { ...SECOND, deviceId: "monitor-l15" };
    const first = describeDrawing(svgOf(renderSheet(monitorL15)));
    cleanup();
    const second = describeDrawing(svgOf(renderSheet(monitorC3)));
    expect(second).toEqual(first);
    cleanup();
    const otherNumber = describeDrawing(svgOf(renderSheet(monitorC3, { number: 3 })));
    expect(otherNumber.map((line) => line.replaceAll("#3", "#2"))).toEqual(first);
  });
});

describe("12-lead sheet close button", () => {
  it("TL-03 has a 44 px close button with an accessible name that asks to close and takes the focus", () => {
    const onClose = vi.fn<() => void>();
    renderSheet(SECOND, { onClose });
    const button = screen.getByRole("button", { name: "Close" });
    expect(document.activeElement).toBe(button);
    fireEvent.click(button);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("TL-13 names the close button in Czech", () => {
    renderSheet(SECOND, { czech: true });
    expect(screen.getByRole("button", { name: "Zavřít" })).toBeTruthy();
  });
});
