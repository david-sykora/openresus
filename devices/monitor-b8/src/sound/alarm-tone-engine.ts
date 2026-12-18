import type { Clock } from "@openresus/device-sdk";

import { gainOfVolume } from "./gain.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { ToneId } from "./tone-table.js";

/** The low alarm tone repeats this often while `alarms.lowToneRepeat` is `every25s` (B8-SND-006, OQ-1422). */
export const LOW_TONE_REPEAT_MS = 25_000;

/** The tones that play continuously while their priority is the highest audible one (B8-SND-005). */
type ContinuousTone = "tone-alarm-high" | "tone-alarm-medium";

/** What the alarm tone engine needs from the sound engine. */
export interface AlarmToneDeps {
  /** The injected clock; it times the repeat of the low tone. */
  readonly clock: Clock;
  /** Plays a tone at a gain; `once` plays one pass of a continuous tone. */
  readonly play: (id: ToneId, gain: number, pitchHz?: number, once?: boolean) => void;
  /** Stops a tone. */
  readonly stop: (id: ToneId) => void;
}

/** The device part of the alarm tones (B8-SND-004 to B8-SND-009). */
export interface AlarmToneEngine {
  /** Brings the tones in line with the request of the alarm system. */
  readonly apply: (request: AlarmToneRequest) => void;
  /** Forgets everything the engine was doing, without stopping a tone (the caller stops them all). */
  readonly reset: () => void;
}

/**
 * The continuous tone of a request: the highest audible priority decides (B8-SND-004, B8-SND-005);
 * a pause or a low priority has none.
 *
 * @param request - The request.
 * @returns The tone, or `undefined` when no continuous tone sounds.
 */
export function continuousToneOf(request: AlarmToneRequest): ContinuousTone | undefined {
  if (request.paused) {
    return undefined;
  }
  switch (request.highest) {
    case "high":
      return "tone-alarm-high";
    case "medium":
      return "tone-alarm-medium";
    case "low":
    case undefined:
      return undefined;
  }
}

/** What the engine remembers between two requests. */
interface AlarmToneState {
  current: ContinuousTone | undefined;
  lowOnsets: number;
  reminderTriggers: number;
  latest: AlarmToneRequest | undefined;
  repeat: ReturnType<Clock["setTimeout"]> | undefined;
}

/** The continuous tone follows the highest audible priority: a change stops the old tone and starts the new one at its pass start. */
function followContinuous(
  deps: AlarmToneDeps,
  state: AlarmToneState,
  request: AlarmToneRequest,
): void {
  const wanted = continuousToneOf(request);
  if (wanted === state.current) {
    return;
  }
  if (state.current !== undefined) {
    deps.stop(state.current);
  }
  if (wanted !== undefined) {
    deps.play(wanted, gainOfVolume(request.volumeHighMedium));
  }
  state.current = wanted;
}

/**
 * Creates the engine of the alarm tones. At most one alarm tone sounds: the one of the highest
 * audible priority. A change of that priority stops the old tone and starts the new one at its pass
 * start; the same priority staying does not restart it (B8-SND-005, OQ-1365). A low-priority onset
 * plays one pass of the low tone when nothing higher is audible; it is repeated every 25 s only with
 * `every25s`, while the low priority stays the highest, and is not resumed after an interruption
 * (B8-SND-006, B8-SND-007, OQ-1422). A pause stops the alarm tone at once and the onsets during it
 * play nothing (B8-SND-008). Every reminder trigger plays one pass of the reminder tone (B8-SND-009).
 * The volume is read when a tone starts (OQ-1423).
 *
 * @param deps - The clock and the way to play and stop a tone.
 * @returns The engine.
 */
export function createAlarmToneEngine(deps: AlarmToneDeps): AlarmToneEngine {
  const state: AlarmToneState = {
    current: undefined,
    lowOnsets: 0,
    reminderTriggers: 0,
    latest: undefined,
    repeat: undefined,
  };
  const clearRepeat = (): void => {
    if (state.repeat !== undefined) {
      deps.clock.clearTimeout(state.repeat);
      state.repeat = undefined;
    }
  };
  const playLow = (): void => {
    if (state.latest !== undefined) {
      deps.play("tone-alarm-low", gainOfVolume(state.latest.volumeLow));
    }
  };
  const armRepeat = (): void => {
    state.repeat = deps.clock.setTimeout(() => {
      playLow();
      armRepeat();
    }, LOW_TONE_REPEAT_MS);
  };
  const followLow = (request: AlarmToneRequest): void => {
    const lowSounds = !request.paused && request.highest === "low";
    if (request.lowOnsets > state.lowOnsets && lowSounds) {
      clearRepeat();
      playLow();
      if (request.lowToneRepeat === "every25s") {
        armRepeat();
      }
    }
    state.lowOnsets = request.lowOnsets;
    if (!lowSounds || request.lowToneRepeat === "once") {
      clearRepeat();
    }
  };
  return {
    apply(request: AlarmToneRequest): void {
      state.latest = request;
      if (request.reminderTriggers > state.reminderTriggers) {
        deps.play("tone-alarm-reminder", gainOfVolume(request.reminderVolume));
      }
      state.reminderTriggers = request.reminderTriggers;
      followContinuous(deps, state, request);
      followLow(request);
    },
    reset(): void {
      clearRepeat();
      state.current = undefined;
      state.lowOnsets = 0;
      state.reminderTriggers = 0;
      state.latest = undefined;
    },
  };
}
