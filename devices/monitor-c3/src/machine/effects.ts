import type { DeviceAction, ReportId } from "@openresus/protocol";

import type { Ecg12Sex } from "../ecg12/index.js";
import type { ToneId } from "../sound/tone-table.js";
import type { VoiceId } from "../sound/voice-files.js";

/** The device asks the audio service to play a tone at a gain from 0 to 1 (`tone:<id>`, SN08). */
export interface PlayToneEffect {
  readonly type: "playTone";
  readonly id: ToneId;
  readonly gain: number;
  /** The pitch in Hz when it differs from the tone table (C3-ECG-022). */
  readonly pitchHz?: number;
}

/** The device asks the audio service to stop a tone (`tone-stop:<id>`, SN09). */
export interface StopToneEffect {
  readonly type: "stopTone";
  readonly id: ToneId;
}

/** The device asks the audio service to play a voice prompt at a gain from 0 to 1 (`voice:<id>`, SN02). */
export interface PlayVoiceEffect {
  readonly type: "playVoice";
  readonly id: VoiceId;
  readonly gain: number;
}

/** The device asks the audio service to stop the voice prompt that plays (SN02, SN06, SN10). */
export interface StopVoiceEffect {
  readonly type: "stopVoice";
  readonly id: VoiceId;
}

/** The device reports an action to the server (`send:<action>`, for example `powerChanged`). */
export interface SendActionEffect {
  readonly type: "sendAction";
  readonly action: DeviceAction;
}

/** The device writes a line into the event log (`log:<text>`, 13-statechart "Event log entries"). */
export interface LogEventEffect {
  readonly type: "logEvent";
  /** The text of the line, for example `NIBP result: 123/83 (96) mmHg`. */
  readonly text: string;
  /** The clock time of the entry in milliseconds. */
  readonly atMs: number;
}

/**
 * `Start` saved the 10 s that end at the press (DG09, C3-L12-026): the runtime freezes that part of
 * the signal history at once into a pending window, because the dialog has no timeout.
 */
export interface Ecg12WindowSavedEffect {
  readonly type: "ecg12WindowSaved";
  /** Session time at which the saved window starts, in whole milliseconds. */
  readonly windowStartMs: number;
}

/**
 * The analysis ended (DG17, C3-L12-032): the runtime makes the record from the pending window,
 * keeps it and sends `twelveLeadAcquired`. The window is not part of the effect: the machine does
 * not know the signal history.
 */
export interface RecordTwelveLeadEffect {
  readonly type: "recordTwelveLead";
  readonly reportId: ReportId;
  /** Session time at the end of the analysis, in whole milliseconds. */
  readonly at: number;
  readonly ageYears: number;
  readonly ageDefaulted: boolean;
  readonly sex: Ecg12Sex;
  readonly sexDefaulted: boolean;
}

/** `Print` asks the host to open the shared 12-lead view with the record (DG18, C3-L12-040). */
export interface OpenTwelveLeadViewEffect {
  readonly type: "openTwelveLeadView";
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
  | Ecg12WindowSavedEffect
  | RecordTwelveLeadEffect
  | OpenTwelveLeadViewEffect;

/** The effects that go to the audio service. */
export type SoundEffect = PlayToneEffect | StopToneEffect | PlayVoiceEffect | StopVoiceEffect;
