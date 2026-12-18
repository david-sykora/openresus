import { beforeAll, describe, expect, it } from "vitest";

import { ECG_LEADS, sampleEcgLeads } from "@openresus/waveforms";

import { drawText, textWidthPx } from "./bitmap-font.js";
import { encodePng } from "./png-encoder.js";
import { rhythmById } from "./rhythms.js";
import {
  BACKGROUND,
  MAJOR_GRID,
  MINOR_GRID,
  PX_PER_MM,
  SECOND_MARK,
  TRACE,
  createPaper,
} from "./strip-raster.js";
import {
  LEFT_MARGIN_MM,
  PAGE_HEIGHT_MM,
  PAGE_SAMPLE_RATE_HZ,
  PAGE_WIDTH_MM,
  ROW_PITCH_MM,
  buildTwelveLeadPage,
  pathologyLabel,
  pathologyOfValue,
} from "./twelve-lead-page.js";

import type { GrayImage } from "./png-encoder.js";

/** Largest size of a review page in bytes. */
const MAX_PAGE_BYTES = 120_000;

/** Pixel columns of the four columns of a row: each is 2.5 s = 62.5 mm wide. */
const COLUMN_WIDTH_PX = 62.5 * PX_PER_MM;

const HEADER_MM = 10;
const BASELINE_OFFSET_MM = 20;

let sinusPage: GrayImage = { width: 0, height: 0, pixels: new Uint8Array(0) };

beforeAll(() => {
  sinusPage = buildTwelveLeadPage(rhythmById("sinus", 0));
});

function pixel(image: GrayImage, column: number, row: number): number {
  return image.pixels.at(row * image.width + column) ?? -1;
}

function baselineRowPx(row: number): number {
  return (HEADER_MM + row * ROW_PITCH_MM + BASELINE_OFFSET_MM) * PX_PER_MM;
}

function darkNear(image: GrayImage, column: number, row: number, radius: number): boolean {
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (pixel(image, column + dx, row + dy) === TRACE) {
        return true;
      }
    }
  }
  return false;
}

function darkCount(
  image: GrayImage,
  left: number,
  top: number,
  width: number,
  height: number,
): number {
  let count = 0;
  for (let row = top; row < top + height; row += 1) {
    for (let column = left; column < left + width; column += 1) {
      if (pixel(image, column, row) === TRACE) {
        count += 1;
      }
    }
  }
  return count;
}

describe("12-lead review page", () => {
  it("is 4 pixels per millimetre: 12 mm of margin and 10 s at 25 mm/s wide, a header and four rows of 30 mm high", () => {
    expect(PX_PER_MM).toBe(4);
    expect(PAGE_WIDTH_MM).toBe(LEFT_MARGIN_MM + 250);
    expect(PAGE_HEIGHT_MM).toBe(HEADER_MM + 4 * ROW_PITCH_MM + 10);
    expect(sinusPage.width).toBe(PAGE_WIDTH_MM * PX_PER_MM);
    expect(sinusPage.height).toBe(PAGE_HEIGHT_MM * PX_PER_MM);
    expect(sinusPage.pixels).toHaveLength(sinusPage.width * sinusPage.height);
  });

  it("draws the grid: thin lines every 1 mm, heavier every 5 mm and darkest every 25 mm (one second)", () => {
    // Row 2 lies between the horizontal lines and above the first trace, so only vertical lines show.
    expect(pixel(sinusPage, 4, 2)).toBe(MINOR_GRID);
    expect(pixel(sinusPage, 20, 2)).toBe(MAJOR_GRID);
    expect(pixel(sinusPage, 100, 2)).toBe(SECOND_MARK);
    expect(pixel(sinusPage, 5, 2)).toBe(BACKGROUND);
  });

  it("starts every row with a 1 mV pulse of 10 mm height and 200 ms (5 mm) width", () => {
    for (let row = 0; row < 4; row += 1) {
      const baseline = baselineRowPx(row);
      const top = baseline - 10 * PX_PER_MM;

      for (let y = top; y <= baseline; y += 1) {
        expect(pixel(sinusPage, 8, y), `row ${String(row)} left edge`).toBe(TRACE);
        expect(pixel(sinusPage, 28, y), `row ${String(row)} right edge`).toBe(TRACE);
      }
      for (let x = 8; x <= 28; x += 1) {
        expect(pixel(sinusPage, x, top), `row ${String(row)} top`).toBe(TRACE);
      }
      expect(pixel(sinusPage, 18, baseline - 5 * PX_PER_MM + 1)).not.toBe(TRACE);
    }
  });

  it("puts a short vertical mark between the columns of the three rows of cells and none in the strip", () => {
    for (let row = 0; row < 3; row += 1) {
      for (let column = 1; column <= 3; column += 1) {
        const x = LEFT_MARGIN_MM * PX_PER_MM + column * COLUMN_WIDTH_PX;
        const baseline = baselineRowPx(row);

        for (let y = baseline - 12; y <= baseline + 12; y += 1) {
          expect(pixel(sinusPage, x, y), `row ${String(row)} column ${String(column)}`).toBe(TRACE);
        }
      }
    }
    const stripBaseline = baselineRowPx(3);
    const x = LEFT_MARGIN_MM * PX_PER_MM + COLUMN_WIDTH_PX;
    const column = Array.from({ length: 25 }, (_, offset) =>
      pixel(sinusPage, x, stripBaseline - 12 + offset),
    );
    expect(column.every((value) => value === TRACE)).toBe(false);
  });

  it("labels every cell at its top left and the strip, and writes the rhythm id in the header", () => {
    const layout: readonly (readonly string[])[] = [
      ["I", "aVR", "V1", "V4"],
      ["II", "aVL", "V2", "V5"],
      ["III", "aVF", "V3", "V6"],
    ];
    for (const [row, leads] of layout.entries()) {
      for (const [column] of leads.entries()) {
        const left = LEFT_MARGIN_MM * PX_PER_MM + column * COLUMN_WIDTH_PX + 6;
        const top = (HEADER_MM + row * ROW_PITCH_MM) * PX_PER_MM + 6;

        expect(darkCount(sinusPage, left, top, 24, 14), leads.at(column) ?? "").toBeGreaterThan(8);
      }
    }
    expect(
      darkCount(
        sinusPage,
        LEFT_MARGIN_MM * PX_PER_MM + 6,
        (HEADER_MM + 90) * PX_PER_MM + 6,
        24,
        14,
      ),
    ).toBeGreaterThan(8);
    expect(darkCount(sinusPage, 6, 6, 60, 14)).toBeGreaterThan(20);
  });

  it("draws each cell from its own quarter of the 10 s window and the strip over the whole window", () => {
    const result = sampleEcgLeads({
      rhythm: rhythmById("sinus", 0),
      leads: [...ECG_LEADS],
      t0Ms: 0,
      count: 5000,
      sampleRateHz: PAGE_SAMPLE_RATE_HZ,
    });
    const samplesOf = (lead: string): Float32Array =>
      result.samples.at(result.leads.findIndex((name) => name === lead)) ?? new Float32Array(0);
    const cells: readonly (readonly [string, number, number])[] = [
      ["I", 0, 0],
      ["aVR", 0, 1],
      ["V1", 0, 2],
      ["V4", 0, 3],
      ["III", 2, 0],
      ["V6", 2, 3],
    ];
    for (const [lead, row, column] of cells) {
      const samples = samplesOf(lead).subarray(column * 1250, (column + 1) * 1250);
      const extreme = samples.reduce(
        (best, value, index) => (Math.abs(value) > Math.abs(samples.at(best) ?? 0) ? index : best),
        0,
      );
      const x = Math.round(LEFT_MARGIN_MM * PX_PER_MM + column * COLUMN_WIDTH_PX + extreme * 0.2);
      const y = Math.round(baselineRowPx(row) - (samples.at(extreme) ?? 0) * 10 * PX_PER_MM);

      expect(darkNear(sinusPage, x, y, 1), `${lead} extreme`).toBe(true);
    }
    const strip = samplesOf("II");
    const peak = strip.reduce(
      (best, value, index) => (value > (strip.at(best) ?? 0) ? index : best),
      0,
    );
    expect(
      darkNear(
        sinusPage,
        Math.round(LEFT_MARGIN_MM * PX_PER_MM + peak * 0.2),
        Math.round(baselineRowPx(3) - (strip.at(peak) ?? 0) * 10 * PX_PER_MM),
        1,
      ),
    ).toBe(true);
  });

  it("draws the same page every time and another page for another rhythm", () => {
    const again = buildTwelveLeadPage(rhythmById("sinus", 0));
    const other = buildTwelveLeadPage(rhythmById("bundle-branch-block", 0));

    expect(again.pixels).toEqual(sinusPage.pixels);
    expect(other.pixels).not.toEqual(sinusPage.pixels);
  });

  it("keeps a page under 120 KB, also for dense signals", () => {
    for (const id of ["sinus", "atrial-fibrillation", "right-bundle-branch-block"]) {
      const bytes = encodePng(buildTwelveLeadPage(rhythmById(id, 0)));

      expect(bytes.length, id).toBeLessThan(MAX_PAGE_BYTES);
    }
  });
});

describe("12-lead review page with an ECG pathology", () => {
  const VALUE = { preset: "stemiProximalLad", stMm: 4.5, stage: "acute" } as const;

  it("prints the pathology after the rhythm id: the words of the preset, the ST value and the stage", () => {
    expect(pathologyLabel(VALUE)).toBe("STEMI-PROXIMAL-LAD ST 4.5 ACUTE");
    expect(pathologyLabel({ preset: "hyperacuteT", stMm: null, stage: null })).toBe("HYPERACUTE-T");
    expect(pathologyLabel({ preset: "deWinter", stMm: 2, stage: null })).toBe("DE-WINTER ST 2");
    expect(pathologyLabel({ preset: "none", stMm: null, stage: null })).toBe("NONE");
  });

  it("holds the pathology from the first beat of the page: changed at session time 0, from none", () => {
    expect(pathologyOfValue(VALUE)).toEqual({
      ...VALUE,
      sinceMs: 0,
      previous: { preset: "none", stMm: null, stage: null },
    });
  });

  it("differs from the page without a pathology in the header and, with the filled layer table, in the traces", () => {
    const page = buildTwelveLeadPage(rhythmById("sinus", 0), pathologyOfValue(VALUE));
    const headerRows = HEADER_MM * PX_PER_MM;

    expect(page.width).toBe(sinusPage.width);
    expect(page.height).toBe(sinusPage.height);
    const changed: number[] = [];
    page.pixels.forEach((value, index) => {
      if (value !== sinusPage.pixels.at(index)) {
        changed.push(Math.floor(index / page.width));
      }
    });
    expect(changed.length).toBeGreaterThan(100);
    expect(Math.min(...changed)).toBeLessThan(headerRows);
    expect(Math.max(...changed)).toBeGreaterThan(headerRows);
  });

  it("draws the rhythm id, two spaces and the pathology in the header with the bitmap font", () => {
    const page = buildTwelveLeadPage(rhythmById("sinus", 0), pathologyOfValue(VALUE));
    const expected = createPaper({ widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM });
    drawText(expected, "SINUS  STEMI-PROXIMAL-LAD ST 4.5 ACUTE", 6, 6, 2);

    const rows = HEADER_MM * PX_PER_MM;
    expect(Array.from(page.pixels.subarray(0, rows * page.width))).toEqual(
      Array.from(expected.pixels.subarray(0, rows * expected.width)),
    );
  });
});

describe("12-lead review page of the rhythm paced", () => {
  const NOTE = "NO PACE SPIKES: SHOWN ONLY UNDER A PACING OVERLAY";

  it("prints the note after the rhythm id in the header, in the bitmap font", () => {
    const page = buildTwelveLeadPage(rhythmById("paced", 0));
    const expected = createPaper({ widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM });
    drawText(expected, `PACED  ${NOTE}`, 6, 6, 2);

    const rows = HEADER_MM * PX_PER_MM;
    expect(Array.from(page.pixels.subarray(0, rows * page.width))).toEqual(
      Array.from(expected.pixels.subarray(0, rows * expected.width)),
    );
  });

  it("prints the note after the pathology when the page has one", () => {
    const page = buildTwelveLeadPage(
      rhythmById("paced", 0),
      pathologyOfValue({ preset: "stemiProximalLad", stMm: 4.5, stage: "acute" }),
    );
    const expected = createPaper({ widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM });
    drawText(expected, `PACED  STEMI-PROXIMAL-LAD ST 4.5 ACUTE  ${NOTE}`, 6, 6, 2);

    const rows = HEADER_MM * PX_PER_MM;
    expect(Array.from(page.pixels.subarray(0, rows * page.width))).toEqual(
      Array.from(expected.pixels.subarray(0, rows * expected.width)),
    );
  });

  it("prints no note on the page of another rhythm and fits the note on the page", () => {
    const page = buildTwelveLeadPage(rhythmById("idioventricular", 0));
    const expected = createPaper({ widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM });
    drawText(expected, "IDIOVENTRICULAR", 6, 6, 2);

    const rows = HEADER_MM * PX_PER_MM;
    expect(Array.from(page.pixels.subarray(0, rows * page.width))).toEqual(
      Array.from(expected.pixels.subarray(0, rows * expected.width)),
    );
    expect(textWidthPx(`PACED  ${NOTE}`, 2) + 6).toBeLessThan(page.width);
  });
});
