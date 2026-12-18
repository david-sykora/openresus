import { acknowledge, clearLatched, deactivate, restore } from "@openresus/device-sdk/alarms";

import { NIBP_LIMIT_IDS } from "./alarm-catalogue.js";
import {
  allPause,
  extendedPause,
  firstPause,
  isRunning,
  noPause,
  pauseIsOver,
} from "./audio-pause.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { RunningPause } from "./audio-pause.js";
import type { AudioSlice } from "./audio-state.js";

/** What a press of the audio pause key needs to know about the device (B8-SET-228, B8-SET-230). */
export interface PressSettings {
  /** `alarms.pauseExtendedMin`. */
  readonly extendedMin: number;
  /** `alarms.techDeactivation`. */
  readonly techDeactivation: boolean;
  /** The time of the displayed NIBP result, which identifies it for B8-ALM-124 (OQ-1470). */
  readonly nibpResultAtMs: number | undefined;
}

/** The technical alarms that the pause key deactivates while `alarms.techDeactivation` is on (B8-ALM-123, AI07). */
const DEACTIVATED_BY_KEY: readonly AlarmId[] = ["leadsOff", "spo2ProbeOff"];

/** The state with the pause over: every acknowledged alarm is active again (B8-ALM-129, AI11). */
function restored<TState extends AudioSlice>(state: TState): TState {
  return { ...state, set: restore(state.set), audio: { ...state.audio, pause: noPause() } };
}

/** An alarm is active or latched: the press acknowledges something (AP01). */
function signalled(state: AudioSlice): boolean {
  return state.set.instances.some(
    (instance) => instance.status === "active" || instance.status === "latched",
  );
}

/**
 * The alarms silenced by a press (B8-ALM-121 to B8-ALM-124): latched ones are removed, `Leads off`
 * and `SpO2 probe off` are deactivated while `techDeactivation` is on, the active NIBP limit alarms
 * end until the next NIBP result, every other active alarm is acknowledged. `Pause All Audio for 5
 * min` only acknowledges and removes the latched ones (AP07).
 */
function silenced<TState extends AudioSlice>(
  state: TState,
  pause: RunningPause,
  settings: PressSettings | undefined,
): TState {
  const ids = state.set.instances.map((instance) => instance.id);
  const deactivated = settings?.techDeactivation === true ? DEACTIVATED_BY_KEY : [];
  const nibpActive =
    settings !== undefined &&
    state.set.instances.some(
      (instance) => instance.status === "active" && NIBP_LIMIT_IDS.some((id) => id === instance.id),
    );
  return {
    ...state,
    set: acknowledge(deactivate(clearLatched(state.set), deactivated), ids),
    audio: {
      ...state.audio,
      pause,
      nibpEndedAtMs: nibpActive ? settings.nibpResultAtMs : state.audio.nibpEndedAtMs,
    },
  };
}

/**
 * A release on the audio pause key (B8-ALM-120 to B8-ALM-127, AP01 to AP05): with no pause and an
 * active or latched alarm it silences them and starts the 2 min pause; with no pause and no such
 * alarm it starts the pause of `alarms.pauseExtendedMin` in advance; during the first pause it
 * silences the alarms that came since and starts that pause; during any other pause it ends it and
 * restores the alarms.
 *
 * @param state - The alarms and their sound state.
 * @param settings - The pause length, the deactivation setting and the NIBP result.
 * @param nowMs - The time of the clock.
 * @returns The new state; the machine evaluates the alarms afterwards.
 */
export function pressPauseKey<TState extends AudioSlice>(
  state: TState,
  settings: PressSettings,
  nowMs: number,
): TState {
  const { pause } = state.audio;
  if (isRunning(pause) && !pauseIsOver(pause, nowMs)) {
    return pause.kind === "first"
      ? silenced(state, extendedPause(nowMs, settings.extendedMin), settings)
      : restored(state);
  }
  return signalled(state)
    ? silenced(state, firstPause(nowMs), settings)
    : { ...state, audio: { ...state.audio, pause: extendedPause(nowMs, settings.extendedMin) } };
}

/**
 * `Pause All Audio for 5 min` (B8-ALM-132, AP07): from any state, every active alarm is
 * acknowledged, also a breakthrough alarm, latched alarms are removed and a 5 min pause starts that
 * lets nothing through.
 *
 * @param state - The alarms and their sound state.
 * @param nowMs - The time of the clock.
 * @returns The new state.
 */
export function pauseAllAudio<TState extends AudioSlice>(state: TState, nowMs: number): TState {
  return silenced(state, allPause(nowMs), undefined);
}

/**
 * `Activate All Audible Alarms` (B8-ALM-133, AP08): the pause ends and the alarms are restored; the
 * machine sets the audio-off group to `None`.
 *
 * @param state - The alarms and their sound state.
 * @returns The new state.
 */
export function activateAllAudible<TState extends AudioSlice>(state: TState): TState {
  return restored(state);
}

/**
 * The pause reaches `0:00` (B8-ALM-128, AP06): the alarms are restored.
 *
 * @param state - The alarms and their sound state.
 * @param nowMs - The time of the clock.
 * @returns The new state, the same one while the pause runs or none runs.
 */
export function endPauseWhenOver<TState extends AudioSlice>(state: TState, nowMs: number): TState {
  return pauseIsOver(state.audio.pause, nowMs) ? restored(state) : state;
}
