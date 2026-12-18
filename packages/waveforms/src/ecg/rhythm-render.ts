import { drawLayers } from "./acs/layer-render.js";
import { drawBeat } from "./beat-render.js";
import { templateById } from "./beat-templates.js";
import { continuousSignalsOf } from "./continuous-signals.js";
import { addDipoleSignal } from "./dipole-signal.js";
import { isSuppressed } from "./pacing.js";
import {
  REFERENCE_AMPLITUDE_MV,
  axisTurnFor,
  isContinuous,
  templateIdFor,
} from "./rhythm-model.js";
import { endOfGrid } from "./sample-grid.js";
import { createVectorBuffer } from "./vector-buffer.js";

import type { BeatEvent } from "../schedule/beat-event.js";
import type { BeatLayerSource } from "./acs/beat-layers.js";
import type { BeatDrawing } from "./beat-render.js";
import type { ScaledSignal } from "./continuous-signals.js";
import type { TimeWindow } from "./pacing.js";
import type { RhythmModel } from "./rhythm-model.js";
import type { SampleGrid } from "./sample-grid.js";
import type { VectorBuffer } from "./vector-buffer.js";

/**
 * How far before a window beats are looked up: the last part of a beat (the T
 * and U wave) reaches this far after its QRS onset, in milliseconds.
 */
export const EVENT_LOOKBACK_MS = 2000;

/** How far after a window beats are looked up: the P wave of a beat starts this far before its QRS at most, in milliseconds. */
export const EVENT_LOOKAHEAD_MS = 2000;

function drawingOf(
  model: RhythmModel,
  event: BeatEvent,
  suppressed: readonly TimeWindow[],
): BeatDrawing {
  const turn = axisTurnFor(model.generator, event.beatIndex);
  const dropped = event.qrsMs > 0 && isSuppressed(suppressed, event.at);
  return {
    atMs: event.at,
    ...(event.pWaveAt === undefined ? {} : { pWaveAtMs: event.pWaveAt }),
    qrsMs: event.qrsMs,
    template: templateById(templateIdFor(event.kind, model.generator, model.rhythm.rateBpm)),
    intervalMs: model.intervalMs,
    scale: model.rhythm.amplitudeMv / REFERENCE_AMPLITUDE_MV,
    ...(turn === undefined ? {} : { axisTurn: turn }),
    part: dropped ? "atrial" : "whole",
  };
}

function drawBeats(
  buffer: VectorBuffer,
  grid: SampleGrid,
  model: RhythmModel,
  suppressed: readonly TimeWindow[],
  layers: BeatLayerSource | undefined,
): void {
  const events = model.schedule.beatsBetween(
    grid.startMs - EVENT_LOOKBACK_MS,
    endOfGrid(grid) + EVENT_LOOKAHEAD_MS,
  );
  for (const event of events) {
    const drawing = drawingOf(model, event, suppressed);
    drawBeat(buffer, grid, drawing);
    // A beat is drawn whole with the layers of the pathology in force at its start: its first
    // part, which is its QRS onset when the P wave lies after the QRS (a junctional beat).
    const beatLayers = layers?.(Math.min(event.at, event.pWaveAt ?? event.at));
    if (beatLayers !== undefined) {
      drawLayers(buffer, grid, drawing, beatLayers);
    }
  }
}

/**
 * Draws one rhythm as a heart vector, without overlays. Every pulse shape and every
 * continuous signal is worked out once; the leads are projections of the result.
 *
 * @param model - The prepared rhythm.
 * @param grid - Times of the samples.
 * @param suppressed - Periods in which the ventricular part of a beat is not drawn (pacing capture).
 * @param signals - The continuous signals to add; the rhythm's own when omitted (a test passes counting signals to see how often each is evaluated).
 * @param layers - The ACS layers of the pathology by beat; without it no beat gets a layer.
 * @returns The heart vector over the window in millivolts.
 */
export function renderRhythm(
  model: RhythmModel,
  grid: SampleGrid,
  suppressed: readonly TimeWindow[],
  signals: readonly ScaledSignal[] = continuousSignalsOf(model),
  layers?: BeatLayerSource,
): VectorBuffer {
  const buffer = createVectorBuffer(grid.count);
  if (!isContinuous(model.generator)) {
    drawBeats(buffer, grid, model, suppressed, layers);
  }
  for (const { signal, gain } of signals) {
    addDipoleSignal(buffer, grid, signal, gain);
  }
  return buffer;
}
