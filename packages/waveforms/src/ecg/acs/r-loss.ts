import { drawnPulses } from "../beat-render.js";
import { CHEST_LEADS } from "../ecg-lead.js";
import { projectOnLead, scaleVector } from "../heart-vector.js";
import { pulseRun } from "../pulse-shape.js";
import { timeOfSample } from "../sample-grid.js";
import { addChestShape, addShape } from "../vector-buffer.js";
import { ST_RISE_MS } from "./st-envelope.js";

import type { BeatDrawing } from "../beat-render.js";
import type { WaveName } from "../beat-template.js";
import type { SampleGrid } from "../sample-grid.js";
import type { VectorBuffer } from "../vector-buffer.js";
import type { ScaledRLoss } from "./beat-layers.js";

/**
 * The R loss of the Q/R layer: the share of every QRS force of the beat that
 * points towards the infarct is removed, so the leads that face the infarct lose R amplitude and
 * the early pulse of the layer becomes a Q wave of the pathological duration.
 */

/** The pulses of the QRS: the forces of the ventricles that the R loss removes a share of. */
const QRS_WAVES: ReadonlySet<WaveName> = new Set<WaveName>(["q", "r", "s"]);

/**
 * The share of the R loss that is in force at a time: 1 up to 8 ms before the J point, then a
 * half-cosine to 0 at the J point (the complement of the rise of the ST layer, `ST_RISE_MS`), 0
 * after it. The tails of the QRS pulses reach into the ST segment; the loss concerns the QRS only,
 * so the ST level at J is the one of the ST layer.
 *
 * @param jMs - Session time of the J point.
 * @param timeMs - Session time.
 * @returns The share, from 0 to 1.
 */
export function qrsForceShare(jMs: number, timeMs: number): number {
  if (timeMs <= jMs - ST_RISE_MS) {
    return 1;
  }
  if (timeMs >= jMs) {
    return 0;
  }
  return 0.5 * (1 + Math.cos((Math.PI * (timeMs - (jMs - ST_RISE_MS))) / ST_RISE_MS));
}

/**
 * Removes the share of every QRS force of the beat that points towards the infarct: each pulse of
 * the QRS gets, in its own position and cut off at the J point, the vector
 * `-fraction x max(0, v . d) x d` for the unit direction `d` of the infarct. It changes vectors
 * only, so Einthoven's and Goldberger's identities stay exact. A chest lead with a share `s`
 * (AM-02) gets `s` times the projection of the removed vector back as an addition to that
 * lead alone, so a share of 1 restores the lead fully and a negative share removes more; limb leads
 * never get one.
 *
 * @param buffer - The heart vector over the window; changed in place.
 * @param grid - Times of the samples.
 * @param drawing - The beat.
 * @param loss - The fraction and the unit direction.
 */
export function drawRLoss(
  buffer: VectorBuffer,
  grid: SampleGrid,
  drawing: BeatDrawing,
  loss: ScaledRLoss,
): void {
  const { fraction, direction, chestShare } = loss;
  const jMs = drawing.atMs + drawing.qrsMs;
  for (const { pulse, geometry, vector } of drawnPulses(drawing)) {
    if (QRS_WAVES.has(pulse.wave)) {
      const towards = Math.max(
        0,
        vector.x * direction.x + vector.y * direction.y + vector.z * direction.z,
      );
      const run = pulseRun(grid, geometry);
      const shape = run.shape.map(
        (value, offset) => value * qrsForceShare(jMs, timeOfSample(grid, run.first + offset)),
      );
      const removed = scaleVector(direction, -fraction * towards);
      addShape(buffer, run.first, shape, removed);
      for (const lead of CHEST_LEADS) {
        // A destructured computed key is a typed lookup of the six chest leads.
        const { [lead]: share } = chestShare;
        addChestShape(buffer, lead, run.first, shape, -share * projectOnLead(removed, lead));
      }
    }
  }
}
