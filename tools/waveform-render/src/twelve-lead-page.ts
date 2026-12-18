import { EcgPathologySchema } from "@openresus/protocol";
import type { EcgPathology, EcgPathologyValue, PatientRhythm } from "@openresus/protocol";
import { ECG_LEADS, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead, EcgLeadSamples } from "@openresus/waveforms";

import { drawText } from "./bitmap-font.js";
import {
  createPaper,
  drawSegment,
  drawTrace,
  MM_PER_MV,
  MM_PER_SECOND,
  PX_PER_MM,
} from "./strip-raster.js";

import type { GrayImage } from "./png-encoder.js";

/**
 * A review page of the 12-lead layout of `docs/architecture/twelve-lead.md` (TL-05): three rows
 * of four 2.5 s columns (`I aVR V1 V4` / `II aVL V2 V5` / `III aVF V3 V6`), each column the
 * next quarter of the same 10 s window, and a fourth row with lead II over the whole 10 s.
 * 25 mm/s, 10 mm/mV, a 1 mV calibration pulse of 200 ms at the start of every row, drawn from
 * the samples of `sampleEcgLeads` at 500 Hz.
 */

/** Samples per second of the page. */
export const PAGE_SAMPLE_RATE_HZ = 500;

/** Length of the window the page shows in milliseconds. */
export const PAGE_DURATION_MS = 10_000;

/** Length of one column in milliseconds. */
const COLUMN_DURATION_MS = 2500;

/** The leads of the three rows, column by column from the left. */
const PAGE_ROWS: readonly (readonly EcgLead[])[] = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];

/** Number of columns of a row. */
const COLUMN_COUNT = 4;

/** The lead of the rhythm strip. */
const STRIP_LEAD: EcgLead = "II";

/** Space left of the traces for the calibration pulse, in millimetres. */
export const LEFT_MARGIN_MM = 12;

/** Space above the first row for the rhythm id, in millimetres. */
const HEADER_MM = 10;

/** Distance of two rows, in millimetres (TL-05). */
export const ROW_PITCH_MM = 30;

/** Distance of the zero line from the top of its row, in millimetres. */
const BASELINE_OFFSET_MM = 20;

/** Number of rows including the rhythm strip. */
const ROW_COUNT = 4;

/** Space below the last row, in millimetres. */
const FOOTER_MM = 10;

/** Width of the page in millimetres. */
export const PAGE_WIDTH_MM = LEFT_MARGIN_MM + (PAGE_DURATION_MS / 1000) * MM_PER_SECOND;

/** Height of the page in millimetres. */
export const PAGE_HEIGHT_MM = HEADER_MM + ROW_COUNT * ROW_PITCH_MM + FOOTER_MM;

/** Width of a column in millimetres. */
const COLUMN_WIDTH_MM = (COLUMN_DURATION_MS / 1000) * MM_PER_SECOND;

/** Calibration pulse: 1 mV high and 200 ms (5 mm) wide, starting 2 mm from the left edge. */
const CALIBRATION_LEFT_MM = 2;
const CALIBRATION_WIDTH_MM = 5;

/** Height of the vertical mark between two columns in millimetres, centred on the zero line. */
const SEPARATOR_HEIGHT_MM = 6;

/** Pixels per pixel of the bitmap font. */
const FONT_SCALE = 2;

/** Offset of a lead label from the top left corner of its cell, in millimetres. */
const LABEL_OFFSET_MM = 1.5;

type Point = readonly [number, number];

function mm(value: number): number {
  return value * PX_PER_MM;
}

function baselineOfRow(row: number): number {
  return HEADER_MM + row * ROW_PITCH_MM + BASELINE_OFFSET_MM;
}

function drawPolyline(image: GrayImage, points: readonly Point[]): void {
  for (const [index, from] of points.entries()) {
    const to = points.at(index + 1);
    if (to !== undefined) {
      drawSegment(image, from, to);
    }
  }
}

function drawCalibration(image: GrayImage, row: number): void {
  const baseline = baselineOfRow(row);
  const top = baseline - MM_PER_MV;
  const left = CALIBRATION_LEFT_MM;
  const right = left + CALIBRATION_WIDTH_MM;
  drawPolyline(
    image,
    [
      [left - 1, baseline],
      [left, baseline],
      [left, top],
      [right, top],
      [right, baseline],
      [right + 1, baseline],
    ].map(([x, y]): Point => [mm(x ?? 0), mm(y ?? 0)]),
  );
}

function drawSeparators(image: GrayImage, row: number): void {
  const baseline = baselineOfRow(row);
  for (let column = 1; column < COLUMN_COUNT; column += 1) {
    const x = mm(LEFT_MARGIN_MM + column * COLUMN_WIDTH_MM);
    drawSegment(
      image,
      [x, mm(baseline - SEPARATOR_HEIGHT_MM / 2)],
      [x, mm(baseline + SEPARATOR_HEIGHT_MM / 2)],
    );
  }
}

function drawLabel(image: GrayImage, text: string, leftMm: number, row: number): void {
  drawText(
    image,
    text,
    Math.round(mm(leftMm + LABEL_OFFSET_MM)),
    Math.round(mm(HEADER_MM + row * ROW_PITCH_MM + LABEL_OFFSET_MM)),
    FONT_SCALE,
  );
}

/**
 * The one-line notes that the header of a page prints after the rhythm id (and the pathology), by
 * rhythm id: the rhythm `paced` draws no pace spike of its own.
 */
const HEADER_NOTES: ReadonlyMap<string, string> = new Map<string, string>([
  ["paced", "NO PACE SPIKES: SHOWN ONLY UNDER A PACING OVERLAY"],
]);

/** The value of "no pathology" that a pathology of the page replaces at session time 0. */
const NO_PATHOLOGY_VALUE: EcgPathologyValue = { preset: "none", stMm: null, stage: null };

/**
 * The pathology of a value that holds from the first beat of the page: changed at session time 0,
 * from none.
 *
 * @param value - Preset, ST value and stage of a command.
 * @returns The pathology of the snapshot form.
 */
export function pathologyOfValue(value: EcgPathologyValue): EcgPathology {
  return EcgPathologySchema.parse({ ...value, sinceMs: 0, previous: NO_PATHOLOGY_VALUE });
}

/**
 * The part of a file name that tells the pathology: the preset, then the ST value and the stage
 * where there are some, so that stages and ST values do not overwrite each other. The review pages
 * and the 12-lead golden files with a pathology are named with it.
 *
 * @param value - Preset, ST value and stage.
 * @returns The text, for example `stemiProximalLad-4.5-acute`.
 */
export function pathologyName(value: EcgPathologyValue): string {
  return [
    value.preset,
    ...(value.stMm === null ? [] : [String(value.stMm)]),
    ...(value.stage === null ? [] : [value.stage]),
  ].join("-");
}

/**
 * The text of the pathology in the header of the page, in capitals with the words of the preset id
 * joined by hyphens, for example `STEMI-PROXIMAL-LAD ST 4.5 ACUTE`.
 *
 * @param value - Preset, ST value and stage.
 * @returns The text; `NONE` for no pathology.
 */
export function pathologyLabel(value: EcgPathologyValue): string {
  const words = value.preset.replace(/([A-Z])/gu, "-$1").toUpperCase();
  return [
    words,
    ...(value.stMm === null ? [] : [`ST ${String(value.stMm)}`]),
    ...(value.stage === null ? [] : [value.stage.toUpperCase()]),
  ].join(" ");
}

function leadSamples(result: EcgLeadSamples, lead: EcgLead): Float32Array {
  return result.samples.at(result.leads.indexOf(lead)) ?? new Float32Array(0);
}

function drawRow(
  image: GrayImage,
  result: EcgLeadSamples,
  row: number,
  leads: readonly EcgLead[],
): void {
  drawCalibration(image, row);
  drawSeparators(image, row);
  const columnSamples = (COLUMN_DURATION_MS / 1000) * PAGE_SAMPLE_RATE_HZ;
  for (const [column, lead] of leads.entries()) {
    const leftMm = LEFT_MARGIN_MM + column * COLUMN_WIDTH_MM;
    drawTrace(image, {
      samples: leadSamples(result, lead).subarray(
        column * columnSamples,
        (column + 1) * columnSamples,
      ),
      sampleRateHz: PAGE_SAMPLE_RATE_HZ,
      leftMm,
      baselineMm: baselineOfRow(row),
    });
    drawLabel(image, lead, leftMm, row);
  }
}

function drawStrip(image: GrayImage, result: EcgLeadSamples): void {
  const row = PAGE_ROWS.length;
  drawCalibration(image, row);
  drawTrace(image, {
    samples: leadSamples(result, STRIP_LEAD),
    sampleRateHz: PAGE_SAMPLE_RATE_HZ,
    leftMm: LEFT_MARGIN_MM,
    baselineMm: baselineOfRow(row),
  });
  drawLabel(image, STRIP_LEAD, LEFT_MARGIN_MM, row);
}

/**
 * Draws the review page of a rhythm: the grid (1 mm and 5 mm), the twelve leads of the first
 * 10 s from session time 0, the lead II strip, the calibration pulses, the lead labels and
 * the rhythm id, followed by the pathology when the page has one and by the note of
 * the rhythm when it has one (the rhythm `paced`: no pace spikes of its own).
 *
 * @param rhythm - The rhythm, started at session time 0.
 * @param pathology - The pathology of the patient, in force from session time 0; none when omitted.
 * @returns The page as a grayscale image of 4 pixels per millimetre.
 */
export function buildTwelveLeadPage(rhythm: PatientRhythm, pathology?: EcgPathology): GrayImage {
  const result = sampleEcgLeads({
    rhythm,
    ...(pathology === undefined ? {} : { pathology }),
    leads: [...ECG_LEADS],
    t0Ms: 0,
    count: (PAGE_DURATION_MS / 1000) * PAGE_SAMPLE_RATE_HZ,
    sampleRateHz: PAGE_SAMPLE_RATE_HZ,
  });
  const image = createPaper({ widthMm: PAGE_WIDTH_MM, heightMm: PAGE_HEIGHT_MM });
  for (const [row, leads] of PAGE_ROWS.entries()) {
    drawRow(image, result, row, leads);
  }
  drawStrip(image, result);
  drawText(
    image,
    [
      rhythm.id.toUpperCase(),
      ...(pathology === undefined ? [] : [pathologyLabel(pathology)]),
      ...(HEADER_NOTES.has(rhythm.id) ? [HEADER_NOTES.get(rhythm.id) ?? ""] : []),
    ].join("  "),
    Math.round(mm(LABEL_OFFSET_MM)),
    Math.round(mm(LABEL_OFFSET_MM)),
    FONT_SCALE,
  );
  return image;
}
