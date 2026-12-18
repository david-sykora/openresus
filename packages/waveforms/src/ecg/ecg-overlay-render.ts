import { createSeededRng } from "@openresus/kernel";

import { drawBeat } from "./beat-render.js";
import { templateById } from "./beat-templates.js";
import { addDipoleSignal } from "./dipole-signal.js";
import {
  createCompressionRng,
  createCprArtefact,
  createMainsNoise,
  createMotionNoise,
} from "./overlay-signals.js";
import { addPaceSpikes, PACED_QRS_MS, pacedIntervalMs } from "./pacing.js";
import { endOfGrid } from "./sample-grid.js";
import { applyShockArtefact } from "./shock-artefact.js";

import type { EcgLead } from "./ecg-lead.js";
import type { EcgOverlays } from "./ecg-overlays.js";
import type { PacingPlan } from "./pacing.js";
import type { SampleGrid } from "./sample-grid.js";
import type { VectorBuffer } from "./vector-buffer.js";

/** Distance from the window within which a paced complex can reach into it, in milliseconds (QRS and repolarisation). */
const COMPLEX_REACH_MS = 2000;

function addNoiseOverlays(
  buffer: VectorBuffer,
  grid: SampleGrid,
  overlays: EcgOverlays,
  seed: number,
): void {
  const rng = createSeededRng(seed).fork("ecg-overlay");
  if (overlays.cpr !== undefined) {
    addDipoleSignal(buffer, grid, createCprArtefact(createCompressionRng(seed), overlays.cpr));
  }
  if (overlays.motion !== undefined) {
    addDipoleSignal(buffer, grid, createMotionNoise(rng.fork("motion"), overlays.motion));
  }
  if (overlays.mains !== undefined) {
    addDipoleSignal(buffer, grid, createMainsNoise(rng.fork("mains"), overlays.mains));
  }
}

function addPacedComplexes(buffer: VectorBuffer, grid: SampleGrid, plan: PacingPlan): void {
  const template = templateById("paced");
  for (const complex of plan.complexes) {
    if (complex.atMs > grid.startMs - COMPLEX_REACH_MS && complex.atMs < endOfGrid(grid)) {
      drawBeat(buffer, grid, {
        atMs: complex.atMs,
        qrsMs: PACED_QRS_MS,
        template,
        intervalMs: pacedIntervalMs(complex),
        scale: 1,
        part: "whole",
      });
    }
  }
}

/**
 * Adds the overlays that are heart vectors to the vector over a window: compression artefact,
 * motion and mains noise (they reach every lead through its lead vector) and the paced complexes
 * of capturing pulses.
 *
 * @param buffer - The heart vector over the window; changed in place.
 * @param grid - Times of the samples.
 * @param overlays - The overlays of the query.
 * @param plan - The pacing plan of the query, or `undefined` without pacing.
 * @param seed - Seed of the current rhythm, which seeds the noise.
 */
export function addVectorOverlays(
  buffer: VectorBuffer,
  grid: SampleGrid,
  overlays: EcgOverlays,
  plan: PacingPlan | undefined,
  seed: number,
): void {
  addNoiseOverlays(buffer, grid, overlays, seed);
  if (plan !== undefined) {
    addPacedComplexes(buffer, grid, plan);
  }
}

/**
 * Adds the overlays of the amplifier to the samples of one lead: the pace markers (2 mV in
 * every lead, they are not a heart vector) and finally the shock artefact (which saturates
 * whatever is there). The identities of the limb leads hold for the heart vector, not for
 * these two.
 *
 * @param signal - Samples in millivolts; changed in place.
 * @param grid - Times of the samples.
 * @param lead - The lead.
 * @param overlays - The overlays of the query.
 * @param plan - The pacing plan of the query, or `undefined` without pacing.
 */
export function applyLeadOverlays(
  signal: Float64Array,
  grid: SampleGrid,
  lead: EcgLead,
  overlays: EcgOverlays,
  plan: PacingPlan | undefined,
): void {
  if (plan !== undefined && overlays.pacing?.spikes !== false) {
    addPaceSpikes(signal, grid, plan.pulseTimesMs);
  }
  if (overlays.shocks !== undefined) {
    applyShockArtefact(signal, grid, lead, overlays.shocks.shockTimesMs);
  }
}
