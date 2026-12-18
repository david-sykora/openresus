import type { ToneDefinition, TonePartial, ToneSegment } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";

/**
 * The twelve tones of MonitorD3 (12-messages-and-sounds, "Tones"). A tone that is not `verified`
 * in `docs/sounds.md` has an id here too: the machine plans it and the engine sends nothing for it
 * (D3-SND-002).
 */
export const TONE_IDS = [
  "tone-key",
  "tone-startup",
  "tone-charging",
  "tone-charge-done",
  "tone-alarm-high",
  "tone-alarm-medium",
  "tone-alarm-low",
  "tone-alarm-reminder",
  "tone-qrs",
  "tone-pulse",
  "tone-nibp-done",
  "tone-metronome",
] as const;

/** A tone that the device plays. */
export type ToneId = (typeof TONE_IDS)[number];

/** The three alarm priorities that have a tone (D3-SND-009). */
export type AlarmPriority = "high" | "medium" | "low";

/** The fundamental of the alarm timbre in Hz. */
const ALARM_HZ = 599.4;
/** The overall gain of the alarm timbre. */
const ALARM_GAIN = 0.36;
/** The partials of the alarm timbre, relative to the fundamental. */
const ALARM_PARTIALS: readonly TonePartial[] = [
  { frequencyHz: 1198.8, gain: 0.4 },
  { frequencyHz: 1798.2, gain: 1 },
  { frequencyHz: 2397.6, gain: 0.34 },
  { frequencyHz: 2997, gain: 0.03 },
];

/** The fundamental of the QRS timbre in Hz at 100 % SpO2 (D3-SND-015). */
export const QRS_HZ = 652.3;
/** The overall gain of the QRS timbre. */
const QRS_GAIN = 0.29;
/** The partials of the QRS timbre as multiples of the fundamental and gains relative to it. */
const QRS_PARTIAL_RATIOS: readonly (readonly [number, number])[] = [
  [2, 0.35],
  [3, 1.68],
  [4, 0.3],
  [5, 0.07],
];

/** The length of one pulse of the alarm timbre in a medium or low pattern, in ms. */
const ALARM_PULSE_MS = 210;
/** The length of a pulse in a high pattern, in ms. */
const HIGH_PULSE_MS = 160;

/** The charge time whose sweep the table entry of `tone-charging` shows, in s (12: 512 Hz at 5.2 s). */
export const CHARGING_EXAMPLE_S = 5.2;
/** The SpO2 whose pitch the table entry of `tone-pulse` shows, in percent (12: 100 %). */
export const PULSE_EXAMPLE_SPO2 = 100;

/** The pitch at which `tone-charging` starts, in Hz. */
const CHARGING_START_HZ = 400;
/** The rise of `tone-charging` in Hz per second of charge time (OQ-2371). */
const CHARGING_RISE_HZ_PER_S = 21.5;

/** The factory interval of each alarm priority in s (D3-ALM-121 to D3-ALM-123). */
export const FACTORY_INTERVAL_S: Readonly<Record<AlarmPriority, number>> = {
  high: 10,
  medium: 20,
  low: 20,
};

/** The silence that ends a pass at the factory interval, in ms (12, "Tones"). */
const FACTORY_SILENCE_MS: Readonly<Record<AlarmPriority, number>> = {
  high: 9860,
  medium: 19_950,
  low: 19_790,
};

const steady = (hz: number, durationMs: number): ToneSegment => ({
  type: "tone",
  startHz: hz,
  endHz: hz,
  durationMs,
});

const silence = (durationMs: number): ToneSegment => ({ type: "silence", durationMs });

/** The group of five pulses of the high pattern: three, a longer gap, two. */
const HIGH_GROUP: readonly ToneSegment[] = [
  steady(ALARM_HZ, HIGH_PULSE_MS),
  silence(90),
  steady(ALARM_HZ, HIGH_PULSE_MS),
  silence(90),
  steady(ALARM_HZ, HIGH_PULSE_MS),
  silence(360),
  steady(ALARM_HZ, HIGH_PULSE_MS),
  silence(90),
  steady(ALARM_HZ, HIGH_PULSE_MS),
];

/** The pass of an alarm tone with the silence that ends it. */
function alarmSegments(priority: AlarmPriority, finalSilenceMs: number): readonly ToneSegment[] {
  switch (priority) {
    case "high":
      return [...HIGH_GROUP, silence(780), ...HIGH_GROUP, silence(finalSilenceMs)];
    case "medium":
      return [
        steady(ALARM_HZ, ALARM_PULSE_MS),
        silence(ALARM_PULSE_MS),
        steady(ALARM_HZ, ALARM_PULSE_MS),
        silence(ALARM_PULSE_MS),
        steady(ALARM_HZ, ALARM_PULSE_MS),
        silence(finalSilenceMs),
      ];
    case "low":
      return [steady(ALARM_HZ, ALARM_PULSE_MS), silence(finalSilenceMs)];
  }
}

/**
 * The alarm tone of a priority at an interval (D3-SND-011): the final silence of the pass is the
 * factory silence plus the difference between the set interval and the factory interval.
 *
 * @param priority - The priority.
 * @param intervalS - The alarm tone interval of the setup profile in seconds.
 * @returns The continuous tone.
 */
export function alarmTone(priority: AlarmPriority, intervalS: number): ToneDefinition {
  const finalSilenceMs =
    entryOf(FACTORY_SILENCE_MS, priority) +
    (intervalS - entryOf(FACTORY_INTERVAL_S, priority)) * 1000;
  return {
    id: `tone-alarm-${priority}`,
    waveform: "sine",
    segments: alarmSegments(priority, finalSilenceMs),
    partials: ALARM_PARTIALS,
    gain: ALARM_GAIN,
    repeat: "continuous",
  };
}

/**
 * The charging tone for a charge time (D3-SND-006): one burst that sweeps from 400 Hz to
 * `400 + 21.5 x t` Hz.
 *
 * @param chargeTimeS - The charge time in seconds, above 0.
 * @returns The tone.
 */
export function chargingTone(chargeTimeS: number): ToneDefinition {
  return {
    id: "tone-charging",
    waveform: "square",
    segments: [
      {
        type: "tone",
        startHz: CHARGING_START_HZ,
        endHz: CHARGING_START_HZ + CHARGING_RISE_HZ_PER_S * chargeTimeS,
        durationMs: chargeTimeS * 1000,
      },
    ],
    repeat: 1,
  };
}

/** A frequency to 0.01 Hz, so the products of the pitch stay free of floating-point noise. */
function roundHz(hz: number): number {
  return Math.round(hz * 100) / 100;
}

/** The QRS timbre on a fundamental: partials at 2, 3, 4 and 5 times it, 55 ms. */
function qrsTimbre(id: ToneId, fundamentalHz: number, durationMs: number): ToneDefinition {
  return {
    id,
    waveform: "sine",
    segments: [steady(fundamentalHz, durationMs)],
    partials: QRS_PARTIAL_RATIOS.map(([ratio, gain]) => ({
      frequencyHz: roundHz(fundamentalHz * ratio),
      gain,
    })),
    gain: QRS_GAIN,
    repeat: 1,
  };
}

/**
 * The pulse tone for a saturation (D3-SND-015): the QRS timbre on `652.3 x (1 - (100 - SpO2) / 100)` Hz.
 *
 * @param spo2 - The displayed SpO2 in percent.
 * @returns The tone.
 */
export function pulseTone(spo2: number): ToneDefinition {
  return qrsTimbre("tone-pulse", pulsePitchHz(spo2), 55);
}

/**
 * The pitch of the pulse tone (D3-SND-015): `652.3 x (1 - (100 - SpO2) / 100)` Hz, to 0.01 Hz.
 *
 * @param spo2 - The displayed SpO2 in percent.
 * @returns The pitch in Hz.
 */
export function pulsePitchHz(spo2: number): number {
  return roundHz(QRS_HZ * (1 - (100 - spo2) / 100));
}

/**
 * The tone table. The pitches, sweeps, bursts, silences, partial gains, overall gains and repeats
 * are the contract (D3-SND-001); level changes inside a pulse are not expressible in the tone
 * model and are left out (D3-SND-024, OQ-2374). The entries of `tone-charging` and `tone-pulse` show
 * the examples of 12 (5.2 s, 100 %); the engine builds the tone for the real charge time and SpO2.
 */
export const TONES: Readonly<Record<ToneId, ToneDefinition>> = {
  "tone-key": { id: "tone-key", waveform: "sine", segments: [steady(1012, 90)], repeat: 1 },
  "tone-startup": {
    id: "tone-startup",
    waveform: "sine",
    segments: [steady(ALARM_HZ, 210)],
    partials: ALARM_PARTIALS,
    gain: ALARM_GAIN,
    repeat: 1,
  },
  "tone-charging": chargingTone(CHARGING_EXAMPLE_S),
  "tone-charge-done": {
    id: "tone-charge-done",
    waveform: "sine",
    segments: [steady(1761.3, 365), silence(435)],
    partials: [
      { frequencyHz: 880.7, gain: 0.6 },
      { frequencyHz: 1320.9, gain: 0.27 },
      { frequencyHz: 2201.5, gain: 0.11 },
      { frequencyHz: 440.4, gain: 0.07 },
    ],
    gain: 0.49,
    repeat: "continuous",
  },
  "tone-alarm-high": alarmTone("high", FACTORY_INTERVAL_S.high),
  "tone-alarm-medium": alarmTone("medium", FACTORY_INTERVAL_S.medium),
  "tone-alarm-low": alarmTone("low", FACTORY_INTERVAL_S.low),
  "tone-alarm-reminder": {
    id: "tone-alarm-reminder",
    waveform: "sine",
    segments: [steady(ALARM_HZ, 210)],
    partials: ALARM_PARTIALS,
    gain: ALARM_GAIN,
    repeat: 1,
  },
  "tone-qrs": qrsTimbre("tone-qrs", QRS_HZ, 55),
  "tone-pulse": pulseTone(PULSE_EXAMPLE_SPO2),
  "tone-nibp-done": qrsTimbre("tone-nibp-done", QRS_HZ, 210),
  "tone-metronome": {
    id: "tone-metronome",
    waveform: "sine",
    segments: [steady(620, 30)],
    partials: [{ frequencyHz: 1650, gain: 0.63 }],
    gain: 0.61,
    repeat: 1,
  },
};
