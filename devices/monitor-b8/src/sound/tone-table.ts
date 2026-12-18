import type { ToneDefinition, ToneSegment } from "@openresus/device-sdk";

/**
 * The ten tones of MonitorB8 (12-messages-and-sounds, "Tones"). A tone that is not `verified` in
 * `docs/sounds.md` has an id here too: the machine plans it and the engine sends nothing for it
 * (B8-SND-002).
 */
export const TONE_IDS = [
  "tone-alarm-high",
  "tone-alarm-medium",
  "tone-alarm-low",
  "tone-alarm-reminder",
  "tone-beat",
  "tone-pulse",
  "tone-nibp-done",
  "tone-startup",
  "tone-power-fail",
  "tone-touch",
] as const;

/** A tone that the device plays. */
export type ToneId = (typeof TONE_IDS)[number];

/** The length of a pulse of the alarm tones at full level, in ms (OQ-1341, OQ-1342). */
const ALARM_PULSE_MS = 110;
/** The silence between the pulses of one group of an alarm tone, in ms. */
const ALARM_GAP_MS = 90;
/** The pitch of the pulses of `tone-alarm-high` and the working default of `tone-alarm-reminder`, in Hz. */
const HIGH_PITCH_HZ = 510;
/** The pitch of the fundamental of `tone-alarm-medium`, in Hz. */
const MEDIUM_PITCH_HZ = 440;
/** The partial of `tone-alarm-medium` that is about 4 dB lower than the fundamental, in Hz and as a gain. */
const MEDIUM_PARTIAL_HZ = 397;
const MEDIUM_PARTIAL_GAIN = 0.63;
/** The pitch of `tone-alarm-low` and the working default of `tone-startup`, in Hz. */
const LOW_PITCH_HZ = 397;
/** The pitch of the working defaults of `tone-beat` and `tone-touch`, and of `tone-pulse` at 100 % SpO2, in Hz. */
const BEAT_PITCH_HZ = 1000;

const steady = (hz: number, durationMs: number): ToneSegment => ({
  type: "tone",
  startHz: hz,
  endHz: hz,
  durationMs,
});

const silence = (durationMs: number): ToneSegment => ({
  type: "silence",
  durationMs,
});

/**
 * The tone table. The pitches, bursts, silences, partial gains, overall gains and repeats are the
 * contract (B8-SND-001); level changes inside a pulse and the rise and fall of
 * `tone-nibp-done` are not expressible in the tone model and are left out (OQ-1341, OQ-1342).
 */
export const TONES: Readonly<Record<ToneId, ToneDefinition>> = {
  "tone-alarm-high": {
    id: "tone-alarm-high",
    waveform: "square",
    segments: [
      steady(HIGH_PITCH_HZ, ALARM_PULSE_MS),
      silence(ALARM_GAP_MS),
      steady(HIGH_PITCH_HZ, ALARM_PULSE_MS),
      silence(ALARM_GAP_MS),
      steady(HIGH_PITCH_HZ, ALARM_PULSE_MS),
      silence(490),
    ],
    repeat: "continuous",
  },
  "tone-alarm-medium": {
    id: "tone-alarm-medium",
    waveform: "square",
    segments: [
      steady(MEDIUM_PITCH_HZ, ALARM_PULSE_MS),
      silence(ALARM_GAP_MS),
      steady(MEDIUM_PITCH_HZ, ALARM_PULSE_MS),
      silence(2390),
    ],
    partials: [{ frequencyHz: MEDIUM_PARTIAL_HZ, gain: MEDIUM_PARTIAL_GAIN }],
    repeat: "continuous",
  },
  "tone-alarm-low": {
    id: "tone-alarm-low",
    waveform: "square",
    segments: [steady(LOW_PITCH_HZ, 500)],
    repeat: 1,
  },
  "tone-alarm-reminder": {
    id: "tone-alarm-reminder",
    waveform: "square",
    segments: [steady(HIGH_PITCH_HZ, ALARM_PULSE_MS)],
    repeat: 1,
  },
  "tone-beat": {
    id: "tone-beat",
    waveform: "sine",
    segments: [steady(BEAT_PITCH_HZ, 50)],
    repeat: 1,
  },
  "tone-pulse": {
    id: "tone-pulse",
    waveform: "sine",
    segments: [steady(BEAT_PITCH_HZ, 50)],
    repeat: 1,
  },
  "tone-nibp-done": {
    id: "tone-nibp-done",
    waveform: "sine",
    segments: [steady(523, 190)],
    partials: [
      { frequencyHz: 1046, gain: 3.16 },
      { frequencyHz: 1569, gain: 2 },
      { frequencyHz: 2092, gain: 1.78 },
      { frequencyHz: 2615, gain: 1.26 },
    ],
    gain: 0.11,
    repeat: 1,
  },
  "tone-startup": {
    id: "tone-startup",
    waveform: "square",
    segments: [steady(LOW_PITCH_HZ, 500)],
    repeat: 1,
  },
  "tone-power-fail": {
    id: "tone-power-fail",
    waveform: "square",
    segments: [steady(HIGH_PITCH_HZ, 200), silence(200)],
    repeat: "continuous",
  },
  "tone-touch": {
    id: "tone-touch",
    waveform: "sine",
    segments: [steady(BEAT_PITCH_HZ, 20)],
    repeat: 1,
  },
};
