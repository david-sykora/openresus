import { createLayerSource } from "./acs/beat-layers.js";
import { ACS_LAYER_TABLE } from "./acs/layer-table.js";
import { continuousSignalsOf } from "./continuous-signals.js";
import { planCrossFade, fadeWeight } from "./cross-fade.js";
import { addVectorOverlays, applyLeadOverlays } from "./ecg-overlay-render.js";
import { planPacingForWindow } from "./pacing-window.js";
import { onsetsBetweenOf } from "./qrs-onsets.js";
import { createRhythmModel } from "./rhythm-model.js";
import { renderRhythm } from "./rhythm-render.js";
import { createSampleGrid, endOfGrid, timeOfSample } from "./sample-grid.js";
import { addChestOffsets, blendBuffers, projectBuffer } from "./vector-buffer.js";

import type { BeatLayerSource } from "./acs/beat-layers.js";
import type { LayerTable } from "./acs/layer-data.js";
import type { CrossFade } from "./cross-fade.js";
import type { EcgWindow } from "./ecg-input.js";
import type { EcgLead } from "./ecg-lead.js";
import type { PacingPlan, TimeWindow } from "./pacing.js";
import type { RhythmModel } from "./rhythm-model.js";
import type { SampleGrid } from "./sample-grid.js";
import type { VectorBuffer } from "./vector-buffer.js";

/** The rhythm to draw with everything a beat needs besides the window: the pacing suppression and the ACS layers. */
interface RhythmDrawing {
  readonly grid: SampleGrid;
  readonly suppressed: readonly TimeWindow[];
  readonly layers: BeatLayerSource | undefined;
}

function drawRhythm(model: RhythmModel, drawing: RhythmDrawing): VectorBuffer {
  return renderRhythm(
    model,
    drawing.grid,
    drawing.suppressed,
    continuousSignalsOf(model),
    drawing.layers,
  );
}

/** The heart vector of a rhythm change: the old signal changes into the new one as the fade progresses. */
function renderChange(
  previous: RhythmModel,
  current: RhythmModel,
  drawing: RhythmDrawing,
  fade: CrossFade,
): VectorBuffer {
  const { grid } = drawing;
  const lastMs = timeOfSample(grid, grid.count - 1);
  if (fadeWeight(fade, lastMs) === 0) {
    return drawRhythm(previous, drawing);
  }
  if (fadeWeight(fade, grid.startMs) === 1) {
    return drawRhythm(current, drawing);
  }
  const weights = Float64Array.from({ length: grid.count }, (_, index) =>
    fadeWeight(fade, timeOfSample(grid, index)),
  );
  return blendBuffers(drawRhythm(previous, drawing), drawRhythm(current, drawing), weights);
}

function pacingPlanOf(
  window: EcgWindow,
  grid: SampleGrid,
  current: RhythmModel,
  previous: RhythmModel | undefined,
  fade: CrossFade | undefined,
): PacingPlan | undefined {
  return window.overlays.pacing === undefined
    ? undefined
    : planPacingForWindow(
        window.overlays.pacing,
        { fromMs: grid.startMs, toMs: endOfGrid(grid) },
        onsetsBetweenOf(current, previous, fade),
      );
}

/** Everything about a window that does not depend on a lead: the grid, the heart vector and the pacing plan. */
interface RenderedWindow {
  readonly grid: SampleGrid;
  readonly vectors: VectorBuffer;
  readonly pacing: PacingPlan | undefined;
}

/** The prepared rhythms of a window and the layers of its pathology. */
interface WindowModels {
  readonly current: RhythmModel;
  readonly previous: RhythmModel | undefined;
  readonly layers: BeatLayerSource | undefined;
}

function renderWindow(window: EcgWindow, models: WindowModels): RenderedWindow {
  const { current, previous, layers } = models;
  const grid = createSampleGrid(window.t0Ms, window.count, window.sampleRateHz);
  const fade = previous === undefined ? undefined : planCrossFade(previous, current);
  const pacing = pacingPlanOf(window, grid, current, previous, fade);
  const drawing: RhythmDrawing = { grid, suppressed: pacing?.suppressed ?? [], layers };
  const vectors =
    previous === undefined || fade === undefined
      ? drawRhythm(current, drawing)
      : renderChange(previous, current, drawing, fade);
  addVectorOverlays(vectors, grid, window.overlays, pacing, window.rhythm.seed);
  return { grid, vectors, pacing };
}

/**
 * Draws the ECG of a window in several leads. The rhythm, every pulse shape, every continuous
 * signal and the noise are worked out once as a heart vector; each lead is that vector
 * projected on its lead vector, plus the overlays of the amplifier (pace markers, shock
 * artefact). This is the one renderer behind `sampleEcg` and `sampleEcgLeads`.
 *
 * @param window - The validated window.
 * @param leads - The leads to draw, in the order of the result.
 * @param table - The layer data of the ACS pathology; the production table when omitted. A test passes its own layers here.
 * @returns One array of samples in millivolts per lead, in double precision.
 * @throws {WaveformError} The errors of `createBeatSchedule` for a rhythm that cannot be scheduled
 *   (also for a window of no samples).
 */
export function renderLeads(
  window: EcgWindow,
  leads: readonly EcgLead[],
  table: LayerTable = ACS_LAYER_TABLE,
): readonly Float64Array[] {
  const models: WindowModels = {
    current: createRhythmModel(window.rhythm),
    previous:
      window.previousRhythm === undefined ? undefined : createRhythmModel(window.previousRhythm),
    layers: createLayerSource(window.pathology, table),
  };
  if (window.count === 0) {
    return leads.map(() => new Float64Array(0));
  }
  const { grid, vectors, pacing } = renderWindow(window, models);
  return leads.map((lead) => {
    const signal = projectBuffer(vectors, lead);
    addChestOffsets(signal, vectors, lead);
    applyLeadOverlays(signal, grid, lead, window.overlays, pacing);
    return signal;
  });
}
