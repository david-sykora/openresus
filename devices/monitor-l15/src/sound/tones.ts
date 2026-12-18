import type { ToneDefinition, ToneSegment } from "@openresus/device-sdk";

import { lookupEntry, tableOf } from "../machine/lookup.js";

import type { ToneId } from "../machine/effects.js";

/**
 * The tones of MonitorL15 as synthesiser definitions with the exact
 * parameters of the table "Tones" in 12-messages-and-sounds (L15-SND-008).
 * Waveforms other than the square wave of `tone-alert` and the gains of the
 * partials of `tone-charged` are not specified; they are `sine` and 1
 * (OQ-202).
 */

/** Frequency in Hz and length in ms of `tone-power-on` (L15-SND-009). */
export const POWER_ON_TONE = { frequencyHz: 1000, durationMs: 450 } as const;

/** The alert tone: two 1000 Hz square bursts of 100 ms with 100 ms between them (L15-SND-002). */
export const ALERT_TONE = { frequencyHz: 1000, burstMs: 100, gapMs: 100 } as const;

/** Silence after the alert tone when a voice prompt follows (L15-SND-002). */
export const ALERT_VOICE_GAP_MS = 140;

/** The QRS beep: 1397 Hz, 100 ms (L15-ECG-008). */
export const QRS_TONE = { frequencyHz: 1397, durationMs: 100 } as const;

/** The SpO2 pulse tone: 50 ms, 400 Hz at 50 % rising linearly to 1000 Hz at 100 % (L15-SPO-008, OQ-020). */
export const SPO2_TONE = {
  durationMs: 50,
  lowHz: 400,
  highHz: 1000,
  lowPercent: 50,
  highPercent: 100,
} as const;

/**
 * The charging sweep (L15-MAN-010): 410 Hz at the start, 710 Hz after 2.9 s
 * (100 J), 885 Hz after 5.7 s (200 J); beyond 5.7 s the last slope continues
 * (OQ-164) up to the longest charge, 360 J with the charge time multiplied by
 * 1.3 (13 s, L15-MAN-012, L15-MAN-013).
 */
export const CHARGING_SWEEP = {
  startHz: 410,
  hundredJouleMs: 2900,
  hundredJouleHz: 710,
  twoHundredJouleMs: 5700,
  twoHundredJouleHz: 885,
  longestMs: 13_000,
} as const;

/** The charged tone: 440 Hz with partials, 0.28 s on, 0.24 s off (L15-SND-010). */
export const CHARGED_TONE = {
  fundamentalHz: 440,
  partialsHz: [880, 2200, 2641],
  onMs: 280,
  offMs: 240,
} as const;

/** The apnea onset tone: 1046 Hz, 0.5 s (OQ-166). */
export const APNEA_ONSET_TONE = { frequencyHz: 1046, durationMs: 500 } as const;

/** The priority 3 tone: three 1046 Hz beeps of 100 ms with 150 ms gaps, then 200 ms silence. */
export const PRIORITY3_TONE = {
  frequencyHz: 1046,
  beepMs: 100,
  gapMs: 150,
  endSilenceMs: 200,
} as const;

/** The priority 1 tone: 440 Hz and 880 Hz alternating at 4 Hz with 50 % duty. */
export const PRIORITY1_TONE = { lowHz: 440, highHz: 880, halfPeriodMs: 125 } as const;

/** The priority 2 tone: 698 Hz, continuous. */
export const PRIORITY2_TONE = { frequencyHz: 698, passMs: 1000 } as const;

/**
 * The volumes of the three volume controls: the alarm volume a step from 1 to 10 (L15-SET-100,
 * L15-SND-004, OQ-170), the QRS and SpO2 volumes a step from 0 to 10.
 */
export interface ToneVolumes {
  /** Alarm volume of OPTIONS: sets the level of the tones and prompts without a volume of their own. */
  readonly alarm: number;
  /** QRS volume of the HR area menu (L15-ECG-008). */
  readonly qrs: number;
  /** SpO2 volume of the SpO2 area menu (L15-SPO-006, OQ-192). */
  readonly spo2: number;
}

/** What a tone definition depends on besides its ID. */
export interface ToneRequest {
  readonly id: ToneId;
  /** The volumes in force. */
  readonly volumes: ToneVolumes;
  /** A voice prompt follows the tone (`tone-alert` then ends with a 140 ms silence). */
  readonly voiceFollows?: boolean;
  /** The SpO2 in percent for `tone-spo2-pulse`. */
  readonly spo2Percent?: number;
}

/** Number of steps of a volume control; step 10 is full level. */
export const VOLUME_MAX_STEP = 10;

/**
 * Converts a volume step to a gain (linear, OQ-170).
 *
 * @param step - A step from 0 to 10; other values are limited to that range.
 * @returns The gain from 0 to 1.
 */
export function gainOfStep(step: number): number {
  return Math.min(VOLUME_MAX_STEP, Math.max(0, step)) / VOLUME_MAX_STEP;
}

/**
 * The pitch of the SpO2 pulse tone: linear from 400 Hz at 50 % to 1000 Hz at 100 % (OQ-020).
 *
 * @param percent - The SpO2 in percent; values outside 50 to 100 are limited to it.
 * @returns The frequency in Hz.
 */
export function spo2PulseHz(percent: number): number {
  const { lowHz, highHz, lowPercent, highPercent } = SPO2_TONE;
  const share =
    (Math.min(highPercent, Math.max(lowPercent, percent)) - lowPercent) /
    (highPercent - lowPercent);
  return lowHz + share * (highHz - lowHz);
}

function steady(hz: number, durationMs: number): ToneSegment {
  return { type: "tone", startHz: hz, endHz: hz, durationMs };
}

function silence(durationMs: number): ToneSegment {
  return { type: "silence", durationMs };
}

function chargingSegments(): readonly ToneSegment[] {
  const sweep = CHARGING_SWEEP;
  const hundred = sweep.hundredJouleMs;
  const upperMs = sweep.twoHundredJouleMs - hundred;
  const slopeHzPerMs = (sweep.twoHundredJouleHz - sweep.hundredJouleHz) / upperMs;
  const tailMs = sweep.longestMs - sweep.twoHundredJouleMs;
  return [
    { type: "tone", startHz: sweep.startHz, endHz: sweep.hundredJouleHz, durationMs: hundred },
    {
      type: "tone",
      startHz: sweep.hundredJouleHz,
      endHz: sweep.twoHundredJouleHz,
      durationMs: upperMs,
    },
    {
      type: "tone",
      startHz: sweep.twoHundredJouleHz,
      endHz: sweep.twoHundredJouleHz + slopeHzPerMs * tailMs,
      durationMs: tailMs,
    },
  ];
}

function alertSegments(voiceFollows: boolean): readonly ToneSegment[] {
  const { frequencyHz, burstMs, gapMs } = ALERT_TONE;
  const burst = steady(frequencyHz, burstMs);
  const pair = [burst, silence(gapMs), burst];
  return voiceFollows ? [...pair, silence(ALERT_VOICE_GAP_MS)] : pair;
}

function priority3Segments(): readonly ToneSegment[] {
  const { frequencyHz, beepMs, gapMs, endSilenceMs } = PRIORITY3_TONE;
  const beep = steady(frequencyHz, beepMs);
  return [beep, silence(gapMs), beep, silence(gapMs), beep, silence(endSilenceMs)];
}

function alarmGain(volumes: ToneVolumes): number {
  return gainOfStep(volumes.alarm);
}

type ToneBuilder = (request: ToneRequest) => ToneDefinition | undefined;

function single(request: ToneRequest, hz: number, durationMs: number): ToneDefinition {
  return {
    id: request.id,
    segments: [steady(hz, durationMs)],
    gain: alarmGain(request.volumes),
    repeat: 1,
  };
}

function powerOn(request: ToneRequest): ToneDefinition {
  return single(request, POWER_ON_TONE.frequencyHz, POWER_ON_TONE.durationMs);
}

function charging(request: ToneRequest): ToneDefinition {
  return {
    id: request.id,
    segments: chargingSegments(),
    gain: alarmGain(request.volumes),
    repeat: 1,
  };
}

function charged(request: ToneRequest): ToneDefinition {
  return {
    id: request.id,
    segments: [steady(CHARGED_TONE.fundamentalHz, CHARGED_TONE.onMs), silence(CHARGED_TONE.offMs)],
    partials: CHARGED_TONE.partialsHz.map((frequencyHz) => ({ frequencyHz, gain: 1 })),
    gain: alarmGain(request.volumes),
    repeat: "continuous",
  };
}

function alert(request: ToneRequest): ToneDefinition {
  return {
    id: request.id,
    segments: alertSegments(request.voiceFollows === true),
    waveform: "square",
    gain: alarmGain(request.volumes),
    repeat: 1,
  };
}

function qrs(request: ToneRequest): ToneDefinition {
  return {
    id: request.id,
    segments: [steady(QRS_TONE.frequencyHz, QRS_TONE.durationMs)],
    gain: gainOfStep(request.volumes.qrs),
    repeat: 1,
  };
}

function spo2Pulse(request: ToneRequest): ToneDefinition {
  const percent = request.spo2Percent ?? SPO2_TONE.highPercent;
  return {
    id: request.id,
    segments: [steady(spo2PulseHz(percent), SPO2_TONE.durationMs)],
    gain: gainOfStep(request.volumes.spo2),
    repeat: 1,
  };
}

/** Priority 1 is always at full volume (L15-SND-004). */
function priority1(request: ToneRequest): ToneDefinition {
  const half = PRIORITY1_TONE.halfPeriodMs;
  return {
    id: request.id,
    segments: [
      steady(PRIORITY1_TONE.lowHz, half),
      silence(half),
      steady(PRIORITY1_TONE.highHz, half),
      silence(half),
    ],
    repeat: "continuous",
  };
}

function priority2(request: ToneRequest): ToneDefinition {
  return {
    id: request.id,
    segments: [steady(PRIORITY2_TONE.frequencyHz, PRIORITY2_TONE.passMs)],
    gain: alarmGain(request.volumes),
    repeat: "continuous",
  };
}

function priority3(request: ToneRequest): ToneDefinition {
  return {
    id: request.id,
    segments: priority3Segments(),
    gain: alarmGain(request.volumes),
    repeat: 1,
  };
}

function apneaOnset(request: ToneRequest): ToneDefinition {
  return single(request, APNEA_ONSET_TONE.frequencyHz, APNEA_ONSET_TONE.durationMs);
}

/** The metronome tock is a file, not a synthesised tone. */
function recording(): undefined {
  return undefined;
}

const TONE_BUILDERS: ReadonlyMap<string, ToneBuilder> = tableOf<ToneBuilder>({
  "tone-power-on": powerOn,
  "tone-charging": charging,
  "tone-charged": charged,
  "tone-alert": alert,
  "tone-qrs": qrs,
  "tone-spo2-pulse": spo2Pulse,
  "tone-metronome-tock": recording,
  "tone-priority1": priority1,
  "tone-priority2": priority2,
  "tone-priority3": priority3,
  "tone-apnea-onset": apneaOnset,
} satisfies Record<ToneId, ToneBuilder>);

/**
 * The synthesiser definition of a tone with the volumes applied.
 *
 * @param request - The tone, the volumes and what the tone depends on.
 * @returns The definition; `undefined` for a tone that is a recording
 * (`tone-metronome-tock`), which the sound player plays as a sample.
 */
export function toneDefinition(request: ToneRequest): ToneDefinition | undefined {
  return lookupEntry(TONE_BUILDERS, request.id)(request);
}
