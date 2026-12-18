import type { PatientRhythm } from "@openresus/protocol";
import { sampleEcg } from "@openresus/waveforms";
import type { EcgLead, EcgOverlays } from "@openresus/waveforms";

import { STRIP_DURATION_MS, catalogueRhythms, rhythmById } from "./rhythms.js";
import { MM_PER_SECOND, createPaper, drawTrace } from "./strip-raster.js";

import type { GrayImage } from "./png-encoder.js";
import type { Trace } from "./strip-raster.js";

/** Folder of the strips, relative to the repository root. */
export const ASSET_DIRECTORY = "docs/figures/lead-ii";

/** Samples per second of the strips. */
const STRIP_SAMPLE_RATE_HZ = 250;

/** Height of one row of a strip in millimetres, and the zero line's distance from its top. */
const ROW_HEIGHT_MM = 45;
const ROW_BASELINE_MM = 25;

/** Width of a 10 s strip in millimetres. */
const STRIP_WIDTH_MM = (STRIP_DURATION_MS / 1000) * MM_PER_SECOND;

/** A picture to write: the file name inside the asset folder and the image. */
export interface Figure {
  readonly fileName: string;
  readonly image: GrayImage;
}

/** A picture of a figure set before it is drawn: the file name and how to draw it. */
export interface PlannedFigure {
  readonly fileName: string;
  readonly draw: () => GrayImage;
}

/** One row of a strip: a rhythm, optionally with the rhythm before it and overlays. */
interface StripRow {
  readonly rhythm: PatientRhythm;
  readonly previousRhythm?: PatientRhythm;
  readonly overlays?: EcgOverlays;
}

function samplesOf(row: StripRow, lead: EcgLead, t0Ms: number, durationMs: number): Float32Array {
  return sampleEcg({
    rhythm: row.rhythm,
    ...(row.previousRhythm === undefined ? {} : { previousRhythm: row.previousRhythm }),
    lead,
    t0Ms,
    count: (durationMs * STRIP_SAMPLE_RATE_HZ) / 1000,
    sampleRateHz: STRIP_SAMPLE_RATE_HZ,
    ...(row.overlays === undefined ? {} : { overlays: row.overlays }),
  });
}

function stripTrace(row: StripRow, rowIndex: number): Trace {
  return {
    samples: samplesOf(row, "II", 0, STRIP_DURATION_MS),
    sampleRateHz: STRIP_SAMPLE_RATE_HZ,
    leftMm: 0,
    baselineMm: rowIndex * ROW_HEIGHT_MM + ROW_BASELINE_MM,
  };
}

function stripFigure(fileName: string, rows: readonly StripRow[]): PlannedFigure {
  return {
    fileName,
    draw: (): GrayImage => {
      const image = createPaper({ widthMm: STRIP_WIDTH_MM, heightMm: rows.length * ROW_HEIGHT_MM });
      for (const [index, row] of rows.entries()) {
        drawTrace(image, stripTrace(row, index));
      }
      return image;
    },
  };
}

function overlayFigures(): readonly PlannedFigure[] {
  const sinus = rhythmById("sinus", 0);
  const slow = rhythmById("sinus-bradycardia", 0);
  const pacedPulses = (periodMs: number): number[] =>
    Array.from({ length: 11 }, (_, index) => 500 + index * periodMs);
  return [
    stripFigure("overlay-cpr.png", [
      { rhythm: sinus },
      { rhythm: sinus, overlays: { cpr: { rateCpm: 110, quality: 0.9 } } },
      { rhythm: sinus, overlays: { cpr: { rateCpm: 110, quality: 0.3 } } },
    ]),
    stripFigure("overlay-motion-mains.png", [
      { rhythm: sinus, overlays: { motion: { intensity: 0.4 } } },
      { rhythm: sinus, overlays: { motion: { intensity: 1 } } },
      { rhythm: sinus, overlays: { mains: { frequencyHz: 50, amplitudeMv: 0.2 } } },
      { rhythm: sinus, overlays: { mains: { frequencyHz: 60, amplitudeMv: 0.2 } } },
    ]),
    stripFigure("overlay-pacing.png", [
      {
        rhythm: slow,
        overlays: {
          pacing: { pulseTimesMs: pacedPulses(1000), currentMa: 40, captureThresholdMa: 70 },
        },
      },
      {
        rhythm: rhythmById("asystole", 0),
        overlays: {
          pacing: { pulseTimesMs: pacedPulses(1000), currentMa: 80, captureThresholdMa: 70 },
        },
      },
      {
        rhythm: slow,
        overlays: {
          pacing: { pulseTimesMs: pacedPulses(700), currentMa: 80, captureThresholdMa: 70 },
        },
      },
    ]),
  ];
}

function changeFigures(): readonly PlannedFigure[] {
  const changeAtMs = 4000;
  const fibrillation = rhythmById("vf", 0);
  const shockedSinus = rhythmById("sinus", changeAtMs);
  return [
    stripFigure("change-sinus-to-vt.png", [
      {
        rhythm: rhythmById("vt-pulse", changeAtMs),
        previousRhythm: rhythmById("sinus", 0),
      },
    ]),
    stripFigure("change-vf-to-sinus-shock.png", [
      {
        rhythm: shockedSinus,
        previousRhythm: fibrillation,
        overlays: { shocks: { shockTimesMs: [changeAtMs] } },
      },
    ]),
  ];
}

/**
 * Plans every picture of the review without drawing it: one strip per catalogue rhythm
 * (lead II, 10 s) and the extra pictures for the overlays and the rhythm changes.
 *
 * @returns The figures in the order they are written.
 */
export function planStripFigures(): readonly PlannedFigure[] {
  return [
    ...catalogueRhythms().map((rhythm) => stripFigure(`${rhythm.id}.png`, [{ rhythm }])),
    ...overlayFigures(),
    ...changeFigures(),
  ];
}

/**
 * Draws every picture of {@link planStripFigures}.
 *
 * @returns The figures in the order they are written.
 */
export function buildFigures(): readonly Figure[] {
  return planStripFigures().map((figure) => ({ fileName: figure.fileName, image: figure.draw() }));
}
