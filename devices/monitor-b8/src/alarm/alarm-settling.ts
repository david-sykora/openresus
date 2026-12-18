import { isAlarmId } from "./alarm-catalogue.js";
import { isRunning } from "./audio-pause.js";
import { updateAudio } from "./audio-state.js";
import { isBreakthrough } from "./breakthrough.js";
import { endPauseWhenOver } from "./pause-key.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { AudioOffGroup } from "./audio-off-groups.js";
import type { AudioSlice } from "./audio-state.js";

/** The alarms of one evaluation with the ids whose priority rose in it. */
export interface Evaluated extends AudioSlice {
  readonly escalated: readonly string[];
}

/**
 * The alarms whose critical limit is reached in an evaluation: the critical reading of an alarm
 * that is on and holds (B8-ALM-140, OQ-1467).
 *
 * @param readings - The readings of the evaluation.
 * @returns The ids of the critical alarms.
 */
export function criticalIdsOf(readings: readonly AlarmReading[]): readonly AlarmId[] {
  return readings
    .filter((reading) => reading.critical === true && reading.gate === "on" && reading.condition)
    .map((reading) => reading.id);
}

/**
 * An acknowledged breakthrough alarm that escalated to high during a pause that lets alarms through
 * is active and audible again (B8-ALM-141, AI12).
 */
function breakThrough<TState extends Evaluated>(
  state: TState,
  critical: readonly AlarmId[],
): TState {
  const { pause } = state.audio;
  if (!isRunning(pause) || !pause.allowsBreakthrough) {
    return state;
  }
  return {
    ...state,
    set: {
      instances: state.set.instances.map((instance) =>
        instance.status === "acknowledged" &&
        state.escalated.includes(instance.id) &&
        isAlarmId(instance.id) &&
        isBreakthrough(instance.id, instance.priority, critical)
          ? { ...instance, status: "active" }
          : instance,
      ),
    },
  };
}

/**
 * What follows an evaluation of the alarms for the sound (05, "Audio pause", "Audible signals"):
 * the breakthrough of an escalated alarm (AI12), the end of a pause that reached `0:00` (AP06,
 * AI11) and the counters and the reminder of the tone request.
 *
 * @param state - The alarms of the evaluation, with the sound state before it.
 * @param critical - The alarms whose critical limit is reached.
 * @param group - The audio-off group in force.
 * @param nowMs - The time of the clock.
 * @returns The state with the sound state after the evaluation.
 */
export function settleAudio<TState extends Evaluated>(
  state: TState,
  critical: readonly AlarmId[],
  group: AudioOffGroup,
  nowMs: number,
): TState {
  const ended = endPauseWhenOver(breakThrough(state, critical), nowMs);
  return { ...ended, audio: updateAudio(ended.audio, ended.set, critical, group, nowMs) };
}
