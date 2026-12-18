import { NO_AUDIO_PAUSE, startAudioPause } from "@openresus/device-sdk/alarms";
import type { AudioPauseState } from "@openresus/device-sdk/alarms";

import { entryOf } from "../lookup.js";

/**
 * The alarm state of 05 ("Alarm states", D3-ALM-130 to D3-ALM-142, the `AP` table) as a pure
 * module: the name of the state, the running pause and their change at a trigger. This is the one
 * place through which every mode and the sync set it.
 */

/** The states of 05: `normal`, `audioOff`, `paused`, `off` (`Alarm Off`) and `aed`. */
export type AlarmStateName = "normal" | "audioOff" | "paused" | "off" | "aed";

/** The mode the alarm system sees: the four modes of the knob. */
export type AlarmModeName = "monitor" | "manual" | "aed" | "pacer";

/**
 * The events of the `AP` table of 05 that change the state: the lamp test end, the mode entries,
 * sync, the Alarm Pause key (`press.pause`), the end of the pause (`timer.pause`), a new alarm
 * volume (`volume.set`), the `Alarm Reset` key (`press.reset`: the state name stays) and the
 * switch-off or the loss of power (`power.off`, AP19, AL17).
 */
export type AlarmStateTrigger =
  | "lampTest.end"
  | "mode.monitor"
  | "mode.manual"
  | "mode.aed"
  | "mode.pacer"
  | "sync.entered"
  | "sync.exited"
  | "press.pause"
  | "timer.pause"
  | "volume.set"
  | "press.reset"
  | "power.off";

/** What the machine remembers of the alarm state: its name and the running pause. */
export interface AlarmStateSlice {
  readonly name: AlarmStateName;
  /** The running pause of `paused` (without breakthrough, D3-ALM-132); none in every other state. */
  readonly pause: AudioPauseState;
}

/** The state of a new mission (D3-PWR-090): `normal`, until the lamp test ends. */
export const INITIAL_ALARM_STATE: AlarmStateSlice = { name: "normal", pause: NO_AUDIO_PAUSE };

/** What a trigger reads besides the state and the mode: the settings in force and the clock. */
export interface AlarmStateInputs {
  /** `alarms.pauseTime`: `permanent` or the pause length in minutes (D3-SET-211). */
  readonly pauseTime: "permanent" | number;
  /** `alarms.audioOff` is `enabled`: the volume 0 is allowed (D3-SET-212). */
  readonly audioOffEnabled: boolean;
  /** The session volume after the trigger (the new volume for `volume.set`). */
  readonly volume: number;
  readonly nowMs: number;
}

/** The inputs of a trigger that reads none of them. */
export const NO_STATE_INPUTS: AlarmStateInputs = {
  pauseTime: 2,
  audioOffEnabled: false,
  volume: 1,
  nowMs: 0,
};

const MS_PER_MINUTE = 60_000;

/** The name of the pause the Alarm Pause key starts. */
const PAUSE_KIND = "alarmPause";

/** The state after the lamp test: `off` in Manual Defib mode, `aed` in AED mode, `normal` otherwise (AP01 to AP03, D3-ALM-130). */
function afterLampTest(mode: AlarmModeName, inputs: AlarmStateInputs): AlarmStateName {
  switch (mode) {
    case "manual":
      return "off";
    case "aed":
      return "aed";
    case "monitor":
    case "pacer":
      return inputs.volume === 0 && inputs.audioOffEnabled ? "audioOff" : "normal";
  }
}

/** Entering Monitor or Pacer mode: `normal` from every state but `paused`, which continues (AP07, AP10, AP13, AP16). */
function afterMonitorOrPacer(name: AlarmStateName): AlarmStateName {
  return name === "paused" ? "paused" : "normal";
}

/** Entering sync: `normal` from `off` and `paused`, the other states stay (AP07, AP12). */
function afterSyncEntered(name: AlarmStateName): AlarmStateName {
  return name === "off" || name === "paused" ? "normal" : name;
}

/** Leaving sync: `off` from `normal`, `audioOff` and `paused`; `off` and `aed` stay (AP08). */
function afterSyncExited(name: AlarmStateName): AlarmStateName {
  return name === "normal" || name === "audioOff" || name === "paused" ? "off" : name;
}

/** An Alarm Pause press: a pause or `off` from `normal` and `audioOff`, `normal` from `paused` and `off`, nothing in AED (AP04 to AP07, D3-ALM-142). */
function afterPausePress(name: AlarmStateName, inputs: AlarmStateInputs): AlarmStateName {
  switch (name) {
    case "normal":
    case "audioOff":
      return inputs.pauseTime === "permanent" ? "off" : "paused";
    case "paused":
    case "off":
      return "normal";
    case "aed":
      return "aed";
  }
}

/** A new volume: 0 with `Enabled` audio off sets `audioOff` from `normal`, 1 to 10 ends it (AP14, AP15). */
function afterVolume(name: AlarmStateName, inputs: AlarmStateInputs): AlarmStateName {
  if (name === "normal" && inputs.volume === 0 && inputs.audioOffEnabled) {
    return "audioOff";
  }
  return name === "audioOff" && inputs.volume >= 1 ? "normal" : name;
}

/** How a trigger changes the name of the state: one rule for each trigger of the `AP` table. */
type NameRule = (
  name: AlarmStateName,
  mode: AlarmModeName,
  inputs: AlarmStateInputs,
) => AlarmStateName;

const NAME_RULES: Readonly<Record<AlarmStateTrigger, NameRule>> = {
  "lampTest.end": (_name, mode, inputs) => afterLampTest(mode, inputs),
  "mode.manual": () => "off",
  "mode.aed": () => "aed",
  "mode.monitor": (name) => afterMonitorOrPacer(name),
  "mode.pacer": (name) => afterMonitorOrPacer(name),
  "sync.entered": (name) => afterSyncEntered(name),
  "sync.exited": (name) => afterSyncExited(name),
  "press.pause": (name, _mode, inputs) => afterPausePress(name, inputs),
  "timer.pause": (name) => (name === "paused" ? "normal" : name),
  "volume.set": (name, _mode, inputs) => afterVolume(name, inputs),
  "press.reset": (name) => name,
  "power.off": () => INITIAL_ALARM_STATE.name,
};

/** The pause of the new state: a new one when a press starts it, the running one while it stays, none otherwise. */
function pauseAfter(
  before: AlarmStateSlice,
  name: AlarmStateName,
  trigger: AlarmStateTrigger,
  inputs: AlarmStateInputs,
): AudioPauseState {
  if (name !== "paused") {
    return NO_AUDIO_PAUSE;
  }
  if (before.name === "paused") {
    return before.pause;
  }
  const minutes = inputs.pauseTime === "permanent" ? 0 : inputs.pauseTime;
  return trigger === "press.pause"
    ? startAudioPause(PAUSE_KIND, inputs.nowMs, minutes * MS_PER_MINUTE, false)
    : NO_AUDIO_PAUSE;
}

/**
 * The alarm state after a trigger (the `AP` table of 05: AP01 to AP16 and AP19; the side effects on
 * the alarms are those of `alarm-transitions.ts`).
 *
 * @param slice - The state before.
 * @param trigger - The event.
 * @param mode - The mode in force after the trigger (the new mode for `mode.*`).
 * @param inputs - The settings in force and the clock; the triggers that need none ignore them.
 * @returns The state after; the same object when nothing changes.
 */
export function alarmStateAfter(
  slice: AlarmStateSlice,
  trigger: AlarmStateTrigger,
  mode: AlarmModeName,
  inputs: AlarmStateInputs = NO_STATE_INPUTS,
): AlarmStateSlice {
  const name = entryOf(NAME_RULES, trigger)(slice.name, mode, inputs);
  const pause = pauseAfter(slice, name, trigger, inputs);
  return name === slice.name && pause === slice.pause ? slice : { name, pause };
}

/**
 * Whether `soft3` reads `Alarm Reset`: the state is `normal` or `audioOff` and the mode is not AED
 * (D3-ALM-160, OQ-2213).
 *
 * @param slice - The alarm state.
 * @param mode - The mode in force.
 * @returns `true` while the label is offered.
 */
export function isAlarmResetOffered(slice: AlarmStateSlice, mode: AlarmModeName): boolean {
  return (slice.name === "normal" || slice.name === "audioOff") && mode !== "aed";
}

/**
 * Whether physiological alarms are presented: `normal` and `audioOff` (D3-ALM-131, D3-ALM-133,
 * D3-ALM-136, D3-ALM-138).
 *
 * @param slice - The alarm state.
 * @returns `true` in `normal` and `audioOff`.
 */
export function arePhysiologicalAlarmsPresented(slice: AlarmStateSlice): boolean {
  return slice.name === "normal" || slice.name === "audioOff";
}
