import { FRESH_ALARMS } from "./alarm-runtime.js";
import { withVolume, minimumVolumeOf, MAX_ALARM_VOLUME } from "./alarm-settings-update.js";
import { alarmStateAfter } from "./alarm-state.js";
import { applyStateEffects, pressReset } from "./alarm-transitions.js";

import type { AlarmRuntime } from "./alarm-runtime.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type {
  AlarmModeName,
  AlarmStateInputs,
  AlarmStateSlice,
  AlarmStateTrigger,
} from "./alarm-state.js";

/** What a trigger reads: the alarms, the state, the settings in force, the profile volume, the mode and the clock. */
export interface TriggerWorld {
  readonly slice: AlarmStateSlice;
  readonly runtime: AlarmRuntime;
  readonly settings: AlarmSettings;
  /** `alarms.volume` of the profile in force: the volume that comes back when audio off ends (D3-ALM-154). */
  readonly profileVolume: number;
  /** The mode in force after the trigger. */
  readonly mode: AlarmModeName;
  /** The pacer `ECG Lead Off` holds: the lead-off alarm is class C (D3-ALM-089). */
  readonly pacerLeadOff: boolean;
  readonly nowMs: number;
}

/** A trigger of the alarm system: an event of the `AP` table, a new volume (`volume`, for `volume.set`), or the `Alarm Reset` key. */
export interface TriggerRequest {
  readonly trigger: AlarmStateTrigger;
  readonly volume?: number;
}

/** The alarms after a trigger. */
export interface TriggerResult {
  readonly slice: AlarmStateSlice;
  readonly runtime: AlarmRuntime;
  readonly settings: AlarmSettings;
}

/** Whether a trigger acts only while the alarms run: after the lamp test and before the switch-off (D3-ALM-009, D3-ALM-142). */
function needsRunning(trigger: AlarmStateTrigger): boolean {
  return (
    trigger === "press.pause" ||
    trigger === "timer.pause" ||
    trigger === "volume.set" ||
    trigger === "press.reset"
  );
}

/** A volume the settings allow: 0 or 1 to 10 by `alarms.audioOff`, whole, and not while alarms are off or for 0 in a pause or AED (D3-ALM-150, D3-ALM-152). */
function volumeAccepted(
  volume: number,
  name: AlarmStateSlice["name"],
  settings: AlarmSettings,
): boolean {
  const zeroOk = name === "normal" || name === "audioOff";
  return (
    name !== "off" &&
    Number.isInteger(volume) &&
    volume >= minimumVolumeOf(settings) &&
    volume <= MAX_ALARM_VOLUME &&
    (volume > 0 || zeroOk)
  );
}

function unchanged(world: TriggerWorld): TriggerResult {
  return { slice: world.slice, runtime: world.runtime, settings: world.settings };
}

function resetResult(world: TriggerWorld): TriggerResult {
  const offered = world.slice.name === "normal" || world.slice.name === "audioOff";
  return offered && world.mode !== "aed"
    ? { ...unchanged(world), runtime: pressReset(world.runtime, world.pacerLeadOff) }
    : unchanged(world);
}

function stateResult(
  world: TriggerWorld,
  trigger: AlarmStateTrigger,
  volume: number,
): TriggerResult {
  const inputs: AlarmStateInputs = {
    pauseTime: world.settings.pauseTime,
    audioOffEnabled: world.settings.audioOff === "enabled",
    volume,
    nowMs: world.nowMs,
  };
  const slice = alarmStateAfter(world.slice, trigger, world.mode, inputs);
  const running = trigger === "lampTest.end" ? { ...world.runtime, running: true } : world.runtime;
  const runtime =
    trigger === "power.off"
      ? FRESH_ALARMS
      : applyStateEffects(running, world.slice.name, slice.name, trigger, world.pacerLeadOff);
  // D3-ALM-154: audio off ends with the volume of the profile unless a new volume ends it (AP04, AP08, AP09, AP16). The
  // volume 0 of a restart within 60 s is looked at once, at the end of the lamp test (OQ-2472); AP19 has no volume action (D3-ALM-212).
  const audioOffHeld = world.slice.name === "audioOff" || trigger === "lampTest.end";
  const leavesAudioOff =
    audioOffHeld &&
    slice.name !== "audioOff" &&
    trigger !== "power.off" &&
    world.settings.volume === 0;
  const settings = withVolume(
    world.settings,
    leavesAudioOff && trigger !== "volume.set" ? world.profileVolume : volume,
  );
  return { slice, runtime, settings };
}

/**
 * The one change of the alarm system at a trigger (the `AP` table of 05, AL07 to AL17): the new
 * alarm state with the pause, the effects on the instances, and the session volume. A trigger that
 * does not apply in the state changes nothing.
 *
 * @param world - What the trigger reads.
 * @param request - The trigger and, for `volume.set`, the new volume.
 * @returns The state, the alarms and the settings after.
 */
export function applyTrigger(world: TriggerWorld, request: TriggerRequest): TriggerResult {
  if (needsRunning(request.trigger) && !world.runtime.running) {
    return unchanged(world);
  }
  if (request.trigger === "press.reset") {
    return resetResult(world);
  }
  const { trigger } = request;
  const requested = request.volume ?? world.settings.volume;
  if (trigger === "volume.set" && !volumeAccepted(requested, world.slice.name, world.settings)) {
    return unchanged(world);
  }
  return stateResult(world, trigger, requested);
}
