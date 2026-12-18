import type { DeviceAction, ReportId, SessionTimeMs } from "@openresus/protocol";

/** ID of a tone of the sound catalogue (12-messages-and-sounds, "Tones"). */
export type ToneId =
  | "tone-power-on"
  | "tone-charging"
  | "tone-charged"
  | "tone-alert"
  | "tone-qrs"
  | "tone-spo2-pulse"
  | "tone-metronome-tock"
  | "tone-priority1"
  | "tone-priority2"
  | "tone-priority3"
  | "tone-apnea-onset";

/** Every voice prompt of the sound catalogue (12-messages-and-sounds, "Voice prompts"). */
export const VOICE_IDS = [
  "voice-push-analyze",
  "voice-analyzing",
  "voice-motion",
  "voice-shock-advised",
  "voice-stand-clear-shock",
  "voice-no-shock-advised",
  "voice-start-cpr",
  "voice-connect-electrodes",
  "voice-ventilate",
  "voice-ventilate-once",
  "voice-replace-battery",
  "voice-check-pulse",
  "voice-if-no-pulse-start-cpr",
  "voice-if-no-pulse-push-analyze",
  "voice-witnessed-arrest",
  "voice-enter-manual-mode",
] as const;

/** ID of a voice prompt of the sound catalogue (12-messages-and-sounds, "Voice prompts"). */
export type VoiceId = (typeof VOICE_IDS)[number];

/** The device asks the audio service to play a tone. */
export interface PlayToneEffect {
  readonly type: "playTone";
  readonly id: ToneId;
  /** The value the tone depends on: the SpO2 in percent for `tone-spo2-pulse`; absent for the other tones. */
  readonly value?: number;
}

/** The device asks the audio service to stop a tone (`tone-stop:<id>` in the statechart). */
export interface StopToneEffect {
  readonly type: "stopTone";
  readonly id: ToneId;
}

/** The device asks the audio service to play a voice prompt. */
export interface PlayVoiceEffect {
  readonly type: "playVoice";
  readonly id: VoiceId;
}

/** The device asks the audio service to stop the voice prompt that is playing. */
export interface StopVoiceEffect {
  readonly type: "stopVoice";
}

/** The device reports an action to the server (for example `powerChanged`). */
export interface SendActionEffect {
  readonly type: "sendAction";
  readonly action: DeviceAction;
}

/** The device adds a line to the event log of the patient record (`log:<text>` in the statechart). */
export interface LogEventEffect {
  readonly type: "logEvent";
  /** The text of the log line, for example `Replace battery`. */
  readonly text: string;
  /** Session time in milliseconds when the line was logged. */
  readonly atMs: number;
}

/**
 * A 12-lead is complete (AQ15): the runtime freezes its window from the signal history, keeps the
 * record for the shared 12-lead view and reports `twelveLeadAcquired` (L15-L12-007).
 */
export interface RecordTwelveLeadEffect {
  readonly type: "recordTwelveLead";
  /** The id of the record, from a fork of the device `Rng` (TL-01). */
  readonly reportId: ReportId;
  /** Session time at which the 10 s window starts (L15-L12-015, OQ-360). */
  readonly windowStartMs: SessionTimeMs;
  /** Session time at which the analysis ended. */
  readonly at: SessionTimeMs;
  /** The wall clock time in milliseconds since the epoch at `at`, for the clock text of the record (L15-SCR-011). */
  readonly wallEpochMs: number;
  /** Age in years, as entered or defaulted. */
  readonly ageYears: number;
  /** The age is the default because none was entered. */
  readonly ageDefaulted: boolean;
  /** Sex, as entered or defaulted. */
  readonly sex: "female" | "male";
  /** The sex is the default because none was entered. */
  readonly sexDefaulted: boolean;
}

/** The device asks the host to open the shared 12-lead view with a record (`timer.printStart` of AQ15, TL-12). */
export interface OpenTwelveLeadEffect {
  readonly type: "openTwelveLead";
  /** The record to show. */
  readonly reportId: ReportId;
}

/** Every effect the machine emits; the machine itself touches no audio, DOM or network. */
export type MachineEffect =
  | PlayToneEffect
  | StopToneEffect
  | PlayVoiceEffect
  | StopVoiceEffect
  | SendActionEffect
  | LogEventEffect
  | RecordTwelveLeadEffect
  | OpenTwelveLeadEffect;
