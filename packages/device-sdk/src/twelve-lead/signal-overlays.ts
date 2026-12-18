import type { EcgOverlays, PacingOverlay } from "@openresus/waveforms";

import type { TwelveLeadSegment, TwelveLeadSignal } from "./twelve-lead-types.js";

/**
 * The pacing overlay of a segment: every pulse of the signal with the capture it had when it was
 * delivered, and the refractory period of the segment. The pulse is drawn (TL-09). The current
 * and the threshold take no part: `capturedPulseTimesMs` decides.
 *
 * @param signal - The frozen signal.
 * @param segment - The segment.
 * @returns The overlay, or `undefined` when the signal holds no pulse.
 */
export function pacingOverlayOf(
  signal: TwelveLeadSignal,
  segment: TwelveLeadSegment,
): PacingOverlay | undefined {
  if (signal.pulses.length === 0) {
    return undefined;
  }
  return {
    pulseTimesMs: signal.pulses.map((pulse) => pulse.atMs),
    currentMa: 0,
    captureThresholdMa: 0,
    ...(segment.refractoryMs === undefined ? {} : { refractoryMs: segment.refractoryMs }),
    capturedPulseTimesMs: signal.pulses
      .filter((pulse) => pulse.captured)
      .map((pulse) => pulse.atMs),
    spikes: true,
  };
}

/**
 * The overlays of a segment: the artefacts the inputs ask for with the device's values, the
 * shocks and the pacing (the rule of the live samplers, with the pulse drawn).
 *
 * @param signal - The frozen signal.
 * @param segment - The segment.
 * @returns The overlays for the waveform engine.
 */
export function overlaysOf(signal: TwelveLeadSignal, segment: TwelveLeadSegment): EcgOverlays {
  const pacing = pacingOverlayOf(signal, segment);
  return {
    ...(segment.cpr.inProgress
      ? { cpr: { rateCpm: signal.cprRateCpm, quality: segment.cpr.quality } }
      : {}),
    ...(segment.motion ? { motion: { intensity: signal.motionIntensity } } : {}),
    ...(segment.ecgNoise
      ? { mains: { frequencyHz: signal.mainsHz, amplitudeMv: signal.mainsAmplitudeMv } }
      : {}),
    ...(signal.shockTimesMs.length === 0
      ? {}
      : { shocks: { shockTimesMs: [...signal.shockTimesMs] } }),
    ...(pacing === undefined ? {} : { pacing }),
  };
}
