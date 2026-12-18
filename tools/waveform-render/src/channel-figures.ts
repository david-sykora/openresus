import { sampleCapnogram, sampleEcg, samplePleth } from "@openresus/waveforms";
import type { EcgOverlays, PlethSampleInput } from "@openresus/waveforms";

import { CHANNEL_DURATION_MS, capnogramCases, plethCases } from "./channel-cases.js";
import { MM_PER_SECOND, createPaper, drawTrace } from "./strip-raster.js";

import type { ChannelCase } from "./channel-cases.js";
import type { Figure, PlannedFigure } from "./figures.js";
import type { GrayImage } from "./png-encoder.js";

/** Folder of the strips of the pleth and capnogram channels, relative to the repository root. */
export const CHANNEL_ASSET_DIRECTORY = "docs/figures/channels";

/** Width of a 10 s strip in millimetres. */
const STRIP_WIDTH_MM = (CHANNEL_DURATION_MS / 1000) * MM_PER_SECOND;

/** Samples per second of the ECG row. */
const ECG_RATE_HZ = 250;

/** One row of a figure: samples, their rate and where and how large they are drawn. */
interface Row {
  readonly samples: Float32Array;
  readonly sampleRateHz: number;
  /** Height of the row in millimetres. */
  readonly heightMm: number;
  /** Distance of the zero line from the top of the row in millimetres. */
  readonly baselineMm: number;
  /** Millimetres per unit of the samples. */
  readonly mmPerUnit: number;
}

/** Scales of the rows (the units are mV, percent and mmHg). */
const ECG_ROW = { sampleRateHz: ECG_RATE_HZ, heightMm: 40, baselineMm: 25, mmPerUnit: 10 } as const;
const PLETH_ROW = { sampleRateHz: 100, heightMm: 24, baselineMm: 20, mmPerUnit: 8 } as const;
const CAPNOGRAM_ROW = { sampleRateHz: 20, heightMm: 28, baselineMm: 26, mmPerUnit: 0.6 } as const;

function stack(rows: readonly Row[]): GrayImage {
  const heightMm = rows.reduce((sum, row) => sum + row.heightMm, 0);
  const image = createPaper({ widthMm: STRIP_WIDTH_MM, heightMm });
  let topMm = 0;
  for (const row of rows) {
    drawTrace(image, {
      samples: row.samples,
      sampleRateHz: row.sampleRateHz,
      leftMm: 0,
      baselineMm: topMm + row.baselineMm,
      mmPerUnit: row.mmPerUnit,
    });
    topMm += row.heightMm;
  }
  return image;
}

function caseNamed<TInput>(
  cases: readonly ChannelCase<TInput>[],
  name: string,
): ChannelCase<TInput> {
  const found = cases.find((entry) => entry.name === name);
  if (found === undefined) {
    throw new Error(`No case ${name}`);
  }
  return found;
}

/** The pacing overlay of a case as the ECG takes it (without the mechanical capture of the patient). */
function ecgOverlaysOf(
  cpr: PlethSampleInput["cpr"],
  pacing: PlethSampleInput["pacing"],
): EcgOverlays {
  return {
    ...(cpr === undefined ? {} : { cpr }),
    ...(pacing === undefined
      ? {}
      : {
          pacing: {
            pulseTimesMs: pacing.pulseTimesMs,
            currentMa: pacing.currentMa,
            captureThresholdMa: pacing.captureThresholdMa,
          },
        }),
  };
}

/** Names of the cases of the channels that one figure shows (no capnogram when absent). */
interface CaseNames {
  readonly pleth: string;
  readonly capnogram?: string;
}

/** The ECG, pleth and (when named) capnogram of one case, one above the other. */
function caseImage(names: CaseNames): GrayImage {
  const pleth = caseNamed(plethCases(), names.pleth).input;
  const ecg = sampleEcg({
    rhythm: pleth.rhythm,
    lead: "II",
    t0Ms: 0,
    count: (CHANNEL_DURATION_MS * ECG_RATE_HZ) / 1000,
    sampleRateHz: ECG_RATE_HZ,
    overlays: ecgOverlaysOf(pleth.cpr, pleth.pacing),
  });
  const rows: Row[] = [
    { ...ECG_ROW, samples: ecg },
    { ...PLETH_ROW, samples: samplePleth(pleth) },
  ];
  if (names.capnogram !== undefined) {
    rows.push({
      ...CAPNOGRAM_ROW,
      samples: sampleCapnogram(caseNamed(capnogramCases(), names.capnogram).input),
    });
  }
  return stack(rows);
}

function caseFigure(fileName: string, names: CaseNames): PlannedFigure {
  return { fileName, draw: () => caseImage(names) };
}

/**
 * Plans the pictures of the review without drawing them: for each case (normal, no pulse, CPR
 * with and without ventilation, pacing with mechanical capture) the ECG (lead II), pleth and
 * capnogram over 10 s.
 *
 * @returns The figures in the order they are written.
 */
export function planChannelFigures(): readonly PlannedFigure[] {
  return [
    caseFigure("normal.png", { pleth: "normal", capnogram: "normal" }),
    caseFigure("no-pulse.png", { pleth: "no-pulse", capnogram: "no-pulse" }),
    caseFigure("cpr.png", { pleth: "cpr", capnogram: "cpr" }),
    caseFigure("cpr-no-ventilation.png", { pleth: "cpr", capnogram: "cpr-no-ventilation" }),
    caseFigure("paced-capture.png", { pleth: "paced-capture" }),
  ];
}

/**
 * Draws every picture of {@link planChannelFigures}.
 *
 * @returns The figures in the order they are written.
 */
export function buildChannelFigures(): readonly Figure[] {
  return planChannelFigures().map((figure) => ({
    fileName: figure.fileName,
    image: figure.draw(),
  }));
}
