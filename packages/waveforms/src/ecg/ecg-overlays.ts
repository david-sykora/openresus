import { z } from "zod";

/** Slowest and fastest compression rate accepted, in compressions per minute. */
export const MIN_CPR_RATE_CPM = 30;
export const MAX_CPR_RATE_CPM = 240;

/** Largest current of the pacer in milliamperes (L15-PAC-001). */
export const MAX_PACING_CURRENT_MA = 200;

/** Most pace pulses one query accepts. */
export const MAX_PACE_PULSES = 20_000;

/** Most shocks one query accepts. */
export const MAX_SHOCKS = 1000;

/** Largest amplitude of the mains noise in millivolts. */
export const MAX_MAINS_AMPLITUDE_MV = 10;

/** Shortest and longest refractory period of the pacer in milliseconds (L15-PAC-004 gives 180 to 270). */
export const MIN_REFRACTORY_MS = 100;
export const MAX_REFRACTORY_MS = 1000;

/**
 * Chest compressions: a rhythmic artefact on every lead. The rate and depth
 * come from the patient flags: the compression rate is that of the device or
 * feedback (110 per minute is a typical default), the depth follows the CPR
 * quality (0 to 1) of the patient model.
 */
export const CprOverlaySchema = z.strictObject({
  rateCpm: z.number().min(MIN_CPR_RATE_CPM).max(MAX_CPR_RATE_CPM),
  quality: z.number().min(0).max(1),
});

/** Electrode motion (patient flag `motion`): `intensity` 1 is the strongest artefact the engine draws. */
export const MotionOverlaySchema = z.strictObject({
  intensity: z.number().min(0).max(1),
});

/** Mains-like noise (patient flag `ecgNoise`) of 50 or 60 hertz. */
export const MainsOverlaySchema = z.strictObject({
  frequencyHz: z.union([z.literal(50), z.literal(60)]),
  amplitudeMv: z.number().min(0).max(MAX_MAINS_AMPLITUDE_MV),
});

/**
 * Shocks delivered by the device: the session times of each shock in
 * milliseconds. Each saturates the amplifier, then the signal recovers
 * exponentially.
 */
export const ShockOverlaySchema = z.strictObject({
  shockTimesMs: z.array(z.number()).max(MAX_SHOCKS),
});

/**
 * The pace pulses the device delivered, with the pacing current and the
 * capture threshold of the patient (`captureThresholdMa`). Every pulse draws
 * a spike. When the current reaches the threshold, each pulse captures: the
 * intrinsic beat of the refractory period after it is suppressed and a paced
 * complex follows the pulse.
 *
 * With `capturedPulseTimesMs` the capture is decided per pulse and the current and the threshold
 * are not used for it: a pulse captures when its time is in the list (and the heart is not
 * refractory), every other pulse draws only its spike. The device records the capture of a pulse
 * when it delivers it (the snapshot flag `pacingCaptured`), so that a later redraw never changes
 * a past pulse.
 *
 * With `spikes: false` the pulse itself is not drawn: a device that shows the pulse as a pace
 * marker of its own (L15-PAC-004) sets it, and only the paced complexes remain. The default is
 * `true`.
 */
export const PacingOverlaySchema = z.strictObject({
  pulseTimesMs: z.array(z.number()).max(MAX_PACE_PULSES),
  currentMa: z.number().min(0).max(MAX_PACING_CURRENT_MA),
  captureThresholdMa: z.number().min(0).max(MAX_PACING_CURRENT_MA),
  refractoryMs: z.number().min(MIN_REFRACTORY_MS).max(MAX_REFRACTORY_MS).optional(),
  capturedPulseTimesMs: z.array(z.number()).max(MAX_PACE_PULSES).optional(),
  spikes: z.boolean().optional(),
});

/** All overlays of an ECG query; each is optional. */
export const EcgOverlaysSchema = z.strictObject({
  cpr: CprOverlaySchema.optional(),
  motion: MotionOverlaySchema.optional(),
  mains: MainsOverlaySchema.optional(),
  shocks: ShockOverlaySchema.optional(),
  pacing: PacingOverlaySchema.optional(),
});

/** Chest compression overlay. */
export type CprOverlay = z.infer<typeof CprOverlaySchema>;
/** Electrode motion overlay. */
export type MotionOverlay = z.infer<typeof MotionOverlaySchema>;
/** Mains-like noise overlay. */
export type MainsOverlay = z.infer<typeof MainsOverlaySchema>;
/** Shock overlay. */
export type ShockOverlay = z.infer<typeof ShockOverlaySchema>;
/** Pacing overlay. */
export type PacingOverlay = z.infer<typeof PacingOverlaySchema>;
/** All overlays of an ECG query. */
export type EcgOverlays = z.infer<typeof EcgOverlaysSchema>;
