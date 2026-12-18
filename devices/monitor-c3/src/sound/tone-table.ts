import type { ToneDefinition } from "@openresus/device-sdk";

import { QRS_TONE_HZ } from "../monitoring/qrs-tone.js";

/**
 * The tones of version 1 (12-messages-and-sounds, "Tones"). `tone-key` is unused (no key tone,
 * C3-SND-004) and the alarm tones, the reminder tone and the jog-dial light are deferred with the
 * alarm system (C3-SND-014), so none of them has an id here.
 */
export const TONE_IDS = [
  "tone-ready",
  "tone-charging",
  "tone-metronome",
  "tone-metronome-high",
  "tone-ventilation",
  "tone-qrs",
  "tone-startup",
] as const;

/** A tone that the device plays. */
export type ToneId = (typeof TONE_IDS)[number];

/** The ready tone sounds without gaps; this is the length of one pass that repeats (C3-SND-002). */
const READY_PASS_MS = 1000;

/** The rising charging tone starts at this pitch and rises by `CHARGING_RISE_HZ_PER_S` (C3-SND-003, OQ-784). */
const CHARGING_START_HZ = 495;
const CHARGING_RISE_HZ_PER_S = 190;
/** The pass is longer than the longest charge (5.3 s at 200 J, 1.3 times that on a low battery). */
const CHARGING_PASS_MS = 8000;

/** The 2756 Hz harmonic of the ready tone is about 14 dB lower than the 1378 Hz fundamental. */
const READY_HARMONIC_GAIN = 0.2;

/**
 * The tones synthesised from the tone table. The pitches, durations and repetitions are the
 * contract (C3-SND-001); the decay of the clicks (OQ-785) and the level of the start-up tone are
 * not expressible in the audio service's tone model and sound at the steady level.
 */
export const TONES: Readonly<Record<ToneId, ToneDefinition>> = {
  "tone-ready": {
    id: "tone-ready",
    segments: [{ type: "tone", startHz: 1378, endHz: 1378, durationMs: READY_PASS_MS }],
    partials: [{ frequencyHz: 2756, gain: READY_HARMONIC_GAIN }],
    repeat: "continuous",
  },
  "tone-charging": {
    id: "tone-charging",
    segments: [
      {
        type: "tone",
        startHz: CHARGING_START_HZ,
        endHz: CHARGING_START_HZ + (CHARGING_RISE_HZ_PER_S * CHARGING_PASS_MS) / 1000,
        durationMs: CHARGING_PASS_MS,
      },
    ],
    repeat: 1,
  },
  "tone-metronome": {
    id: "tone-metronome",
    segments: [{ type: "tone", startHz: 1200, endHz: 1200, durationMs: 50 }],
    repeat: 1,
  },
  "tone-metronome-high": {
    id: "tone-metronome-high",
    segments: [{ type: "tone", startHz: 2400, endHz: 2400, durationMs: 50 }],
    repeat: 1,
  },
  "tone-ventilation": {
    id: "tone-ventilation",
    segments: [
      { type: "tone", startHz: 355, endHz: 410, durationMs: 600 },
      { type: "silence", durationMs: 60 },
      { type: "tone", startHz: 420, endHz: 355, durationMs: 600 },
    ],
    repeat: 1,
  },
  "tone-qrs": {
    id: "tone-qrs",
    segments: [{ type: "tone", startHz: QRS_TONE_HZ, endHz: QRS_TONE_HZ, durationMs: 160 }],
    repeat: 1,
  },
  "tone-startup": {
    id: "tone-startup",
    segments: [
      { type: "tone", startHz: 880, endHz: 880, durationMs: 250 },
      { type: "tone", startHz: 990, endHz: 990, durationMs: 250 },
      { type: "tone", startHz: 1110, endHz: 1110, durationMs: 250 },
      { type: "tone", startHz: 1320, endHz: 1320, durationMs: 250 },
    ],
    repeat: 1,
  },
};
