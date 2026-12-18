import { createRecordingAudioService } from "@openresus/device-sdk";
import type { AudioCall, RecordingAudioService } from "@openresus/device-sdk";

import { quietRig } from "../machine/alarm.test-support.js";
import { driveAlarmTones } from "./alarm-tone-drive.js";
import { createSoundEngine } from "./sound-engine.js";

import type { AlarmSettings } from "../alarm/alarm-settings.js";
import type { RigOptions, MachineRig } from "../machine/machine-rig.test-support.js";
import type { SoundEngine } from "./sound-engine.js";
import type { SoundId, SoundStatus } from "./sound-status.js";

/** A running device whose alarm tones go to a recording audio service on the clock of the rig. */
export interface ToneRig {
  readonly rig: MachineRig;
  readonly audio: RecordingAudioService;
  readonly engine: SoundEngine;
  /** Sends an event and gives the new state to the tone drive, as the runtime does at every change. */
  readonly send: (event: Parameters<MachineRig["send"]>[0]) => void;
  /** Moves the clock by `ms` in steps of at most `stepMs`, giving every new state to the drive. */
  readonly advance: (ms: number, stepMs?: number) => void;
  /** Changes the alarm settings in force as the menus do, and gives the new state to the drive. */
  readonly configure: (change: (settings: AlarmSettings) => AlarmSettings) => void;
  readonly stop: () => void;
}

/** What a test chooses about the tone rig. */
export interface ToneRigOptions extends RigOptions {
  readonly position?: "monitor" | "manual" | "pacer" | "aed";
  /** The status of every sound; `verified` by default so that the tone reaches the audio service. */
  readonly status?: (id: SoundId) => SoundStatus;
  /** Builds the rig; a quiet monitor by default. */
  readonly make?: (options: RigOptions) => MachineRig;
}

/**
 * A device on a fake clock with the alarm tone drive of the runtime in front of a recording audio
 * service. The drive is given each new state, which is what the reactive effect of the runtime does.
 *
 * @param options - The profile, the mode and the sound status.
 * @returns The rig.
 */
export function toneRig(options: ToneRigOptions = {}): ToneRig {
  const { position = "monitor", status = (): SoundStatus => "verified", make, ...rest } = options;
  const rig = make === undefined ? quietRig(position, rest) : make(rest);
  const audio = createRecordingAudioService(rig.clock);
  const engine = createSoundEngine({ audio, clock: rig.clock, status });
  let cancel = driveAlarmTones(engine.setAlarmRequest, rig.clock, rig.snapshot());
  let seen = rig.snapshot();
  const follow = (): void => {
    const next = rig.snapshot();
    if (next !== seen) {
      seen = next;
      cancel();
      cancel = driveAlarmTones(engine.setAlarmRequest, rig.clock, next);
    }
  };
  return {
    rig,
    audio,
    engine,
    send(event): void {
      rig.send(event);
      follow();
    },
    advance(ms, stepMs = 50): void {
      for (let left = ms; left > 0; left -= stepMs) {
        rig.advance(Math.min(stepMs, left));
        follow();
      }
    },
    configure(change): void {
      const settings = rig.snapshot().context.traineeSettings;
      this.send({
        type: "trainee.settingsChanged",
        settings: { ...settings, alarms: change(settings.alarms) },
      });
    },
    stop(): void {
      cancel();
      engine.stopAll();
      rig.stop();
    },
  };
}

/** The ids of the tones the audio service was asked to play, in order. */
export function playedIds(audio: RecordingAudioService): readonly string[] {
  return audio.calls.flatMap((call: AudioCall) =>
    call.type === "playTone" ? [call.definition.id] : [],
  );
}

/** The ids of the tones the audio service was asked to stop, in order. */
export function stoppedIds(audio: RecordingAudioService): readonly string[] {
  return audio.calls.flatMap((call: AudioCall) => (call.type === "stopTone" ? [call.id] : []));
}
