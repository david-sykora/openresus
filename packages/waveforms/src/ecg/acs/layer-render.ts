import { qtScale } from "../beat-render.js";
import { CHEST_LEADS } from "../ecg-lead.js";
import { pulseRun } from "../pulse-shape.js";
import { sampleRange, timeOfSample } from "../sample-grid.js";
import { MAIN_T_CENTRE_MS, MAIN_T_FALL_MS, MAIN_T_RISE_MS } from "../template-data-narrow.js";
import { addChestShape, addShape } from "../vector-buffer.js";
import { drawRLoss } from "./r-loss.js";
import { stTimingOf, stValue, ST_RISE_MS } from "./st-envelope.js";

import type { BeatDrawing } from "../beat-render.js";
import type { BeatTemplateId } from "../beat-template.js";
import type { HeartVector } from "../heart-vector.js";
import type { PulseGeometry, ShapeRun } from "../pulse-shape.js";
import type { SampleGrid } from "../sample-grid.js";
import type { VectorBuffer } from "../vector-buffer.js";
import type {
  BeatLayers,
  ChestOffsetsMv,
  ScaledRGain,
  ScaledStLayer,
  ScaledTPulse,
} from "./beat-layers.js";
import type { StTiming } from "./st-envelope.js";

/**
 * Draws the ACS layers of a beat: the ST, T and Q/R layers of
 * `docs/architecture/twelve-lead.md` section 4 as heart vectors, and the chest corrections as
 * additions to single chest leads. The layers are added to the buffer after the beat's own pulses.
 */

/**
 * The templates whose beats the layers change: the beats conducted from the atria through the
 * normal conduction system.
 */
const LAYER_TEMPLATES: ReadonlySet<BeatTemplateId> = new Set<BeatTemplateId>([
  "normal",
  "junctional",
  "flutter-conducted",
]);

/**
 * Position of the early QRS pulse of the Q/R layer in milliseconds after the QRS onset, and its
 * standard deviation (AM-01): not stretched with the QRS, so a Q wave has the same duration
 * in a narrow and a wide QRS; at least 98 % of its area lies in the first 40 ms.
 */
const QR_CENTRE_MS = 20;
const QR_SIGMA_MS = 7.5;

/**
 * Whether the layers change a beat: its template is `normal`, `junctional` or `flutter-conducted`
 * (by template, not by `conducted`), it has a QRS and its ventricular part is drawn (pacing
 * suppresses it otherwise). Every other beat is unchanged by any layer.
 *
 * @param drawing - The beat.
 * @returns `true` when the layers apply.
 */
function acceptsLayers(drawing: BeatDrawing): boolean {
  return LAYER_TEMPLATES.has(drawing.template.id) && drawing.qrsMs > 0 && drawing.part === "whole";
}

function stRun(grid: SampleGrid, layer: ScaledStLayer, timing: StTiming): ShapeRun {
  const range = sampleRange(grid, timing.jMs - ST_RISE_MS, timing.endMs);
  const shape = Float64Array.from({ length: Math.max(0, range.end - range.first) }, (_, offset) =>
    stValue(layer.shape, timing, timeOfSample(grid, range.first + offset)),
  );
  return { first: range.first, shape };
}

function addRun(
  buffer: VectorBuffer,
  run: ShapeRun,
  vector: HeartVector | undefined,
  chest: ChestOffsetsMv,
): void {
  if (vector !== undefined) {
    addShape(buffer, run.first, run.shape, vector);
  }
  for (const lead of CHEST_LEADS) {
    // A destructured computed key is a typed lookup of the six chest leads.
    const { [lead]: offsetMv } = chest;
    addChestShape(buffer, lead, run.first, run.shape, offsetMv);
  }
}

function drawSt(
  buffer: VectorBuffer,
  grid: SampleGrid,
  drawing: BeatDrawing,
  layer: ScaledStLayer,
): void {
  const timing = stTimingOf(drawing.atMs, drawing.qrsMs, qtScale(drawing.intervalMs));
  addRun(buffer, stRun(grid, layer, timing), layer.vector, layer.chest);
}

function tGeometry(drawing: BeatDrawing, pulse: ScaledTPulse): PulseGeometry {
  const stretch = qtScale(drawing.intervalMs);
  return {
    centreMs: drawing.atMs + drawing.qrsMs + (MAIN_T_CENTRE_MS + pulse.offsetMs) * stretch,
    riseMs: MAIN_T_RISE_MS * pulse.widthFactor * stretch,
    fallMs: MAIN_T_FALL_MS * pulse.widthFactor * stretch,
  };
}

function drawQr(
  buffer: VectorBuffer,
  grid: SampleGrid,
  drawing: BeatDrawing,
  vector: HeartVector,
): void {
  const run = pulseRun(grid, {
    centreMs: drawing.atMs + QR_CENTRE_MS,
    riseMs: QR_SIGMA_MS,
    fallMs: QR_SIGMA_MS,
  });
  addShape(buffer, run.first, run.shape, vector);
}

/** The R gain pulse: centre and width are fractions of the QRS, so it stretches with it (AM-03). */
function drawRGain(
  buffer: VectorBuffer,
  grid: SampleGrid,
  drawing: BeatDrawing,
  gain: ScaledRGain,
): void {
  const run = pulseRun(grid, {
    centreMs: drawing.atMs + gain.centre * drawing.qrsMs,
    riseMs: gain.sigma * drawing.qrsMs,
    fallMs: gain.sigma * drawing.qrsMs,
  });
  addShape(buffer, run.first, run.shape, gain.vector);
}

/**
 * Adds the layers to a beat that is already drawn. A beat the layers do not apply to
 * ({@link acceptsLayers}) is left untouched.
 *
 * @param buffer - The heart vector over the window; changed in place.
 * @param grid - Times of the samples.
 * @param drawing - The beat.
 * @param layers - The layers, scaled and in millivolts.
 */
export function drawLayers(
  buffer: VectorBuffer,
  grid: SampleGrid,
  drawing: BeatDrawing,
  layers: BeatLayers,
): void {
  if (!acceptsLayers(drawing)) {
    return;
  }
  if (layers.st !== undefined) {
    drawSt(buffer, grid, drawing, layers.st);
  }
  for (const pulse of layers.t ?? []) {
    addRun(buffer, pulseRun(grid, tGeometry(drawing, pulse)), pulse.vector, pulse.chest);
  }
  if (layers.qr !== undefined) {
    drawQr(buffer, grid, drawing, layers.qr);
  }
  if (layers.rGain !== undefined) {
    drawRGain(buffer, grid, drawing, layers.rGain);
  }
  if (layers.rLoss !== undefined) {
    drawRLoss(buffer, grid, drawing, layers.rLoss);
  }
}
