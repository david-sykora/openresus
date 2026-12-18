import type { Clock } from "@openresus/kernel";

import { assertValidSampleOptions, assertValidTone, assertValidVolume } from "./tone-validation.js";

import type { AudioService, SampleOptions, ToneDefinition } from "./audio-types.js";

/** Fields every recorded call has. */
interface AudioCallBase {
  /** Clock time at which the call was made, in milliseconds. */
  readonly atMs: number;
}

/** `unlock()` was called. */
export interface UnlockCall extends AudioCallBase {
  readonly type: "unlock";
}

/** `playTone()` was called. */
export interface PlayToneCall extends AudioCallBase {
  readonly type: "playTone";
  readonly definition: ToneDefinition;
}

/** `stopTone()` was called. */
export interface StopToneCall extends AudioCallBase {
  readonly type: "stopTone";
  readonly id: string;
}

/** `playSample()` was called. */
export interface PlaySampleCall extends AudioCallBase {
  readonly type: "playSample";
  readonly url: string;
  readonly options: SampleOptions;
}

/** `stopSample()` was called. */
export interface StopSampleCall extends AudioCallBase {
  readonly type: "stopSample";
  readonly id: string;
}

/** `setVolume()` was called. */
export interface SetVolumeCall extends AudioCallBase {
  readonly type: "setVolume";
  readonly volume: number;
}

/** A call recorded by the test double, with the clock time at which it was made. */
export type AudioCall =
  UnlockCall | PlayToneCall | StopToneCall | PlaySampleCall | StopSampleCall | SetVolumeCall;

/** An {@link AudioService} that makes no sound and records every call. */
export interface RecordingAudioService extends AudioService {
  /** A copy of the calls made so far, oldest first. */
  readonly calls: readonly AudioCall[];
  /** The volume last set (1 initially). */
  readonly volume: number;
  /** Forgets the recorded calls. */
  clearCalls(): void;
}

/**
 * Creates the audio test double: it validates like the real service, records
 * each call with `clock.now()` and plays nothing (L15-SND-007: tests assert the
 * schedule, not audio output). Locked until `unlock()` is called, like the real
 * service; calls made while locked are recorded too.
 *
 * @param clock - Time source for the timestamps, normally a `FakeClock`.
 * @returns The recording service.
 */
export function createRecordingAudioService(clock: Clock): RecordingAudioService {
  let calls: readonly AudioCall[] = [];
  let unlocked = false;
  let volume = 1;
  const record = (call: AudioCall): void => {
    calls = [...calls, call];
  };
  return {
    get isUnlocked(): boolean {
      return unlocked;
    },
    get calls(): readonly AudioCall[] {
      return calls;
    },
    get volume(): number {
      return volume;
    },
    clearCalls: (): void => {
      calls = [];
    },
    unlock: (): Promise<void> => {
      unlocked = true;
      record({ type: "unlock", atMs: clock.now() });
      return Promise.resolve();
    },
    playTone: (definition: ToneDefinition): void => {
      assertValidTone(definition);
      record({ type: "playTone", atMs: clock.now(), definition });
    },
    stopTone: (id: string): void => {
      record({ type: "stopTone", atMs: clock.now(), id });
    },
    // Like the real service, invalid options reject the returned promise instead of throwing.
    playSample: (url: string, options: SampleOptions): Promise<void> =>
      new Promise<void>((resolve) => {
        assertValidSampleOptions(options);
        record({ type: "playSample", atMs: clock.now(), url, options });
        resolve();
      }),
    stopSample: (id: string): void => {
      record({ type: "stopSample", atMs: clock.now(), id });
    },
    setVolume: (newVolume: number): void => {
      assertValidVolume(newVolume);
      volume = newVolume;
      record({ type: "setVolume", atMs: clock.now(), volume: newVolume });
    },
  };
}
