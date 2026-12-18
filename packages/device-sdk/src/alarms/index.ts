/**
 * The pure, model-independent building blocks of a device alarm system (ADR 0024): the limit check,
 * the alarm evaluator with onset delay, latching and priority, the acknowledgement functions, the
 * ranking, the audio pause, the choice of the alarm tone and the blink phase. Every function takes
 * the time as a `nowMs` parameter (read from the injected `Clock` by the caller) and knows no device
 * text, colour or tone. It is a subpath entry (`@openresus/device-sdk/alarms`) like the other SDK
 * modules with their own topic.
 *
 * @packageDocumentation
 */
export { AlarmError } from "./alarm-error.js";
export type { AlarmErrorCode } from "./alarm-error.js";
export { evaluateAlarms } from "./alarm-evaluator.js";
export type { AlarmDefinition, AlarmEvaluation, AlarmInput } from "./alarm-evaluator.js";
export { acknowledge, clearLatched, deactivate, restore } from "./alarm-latching.js";
export { ALARM_PRIORITIES, isMoreUrgent, priorityUrgency } from "./alarm-priority.js";
export type { AlarmPriority } from "./alarm-priority.js";
export { highestPriority, rankAlarms } from "./alarm-ranking.js";
export type { PrioritisedAlarm, RankableAlarm } from "./alarm-ranking.js";
export { EMPTY_ALARM_STATE, instanceOf } from "./alarm-state.js";
export type { AlarmInstance, AlarmSetState, AlarmStatus } from "./alarm-state.js";
export { alarmToneChange, selectAlarmTone } from "./alarm-tone.js";
export type { AlarmToneChange } from "./alarm-tone.js";
export {
  NO_AUDIO_PAUSE,
  cancelAudioPause,
  isAudioPaused,
  remainingMs,
  remainingWholeSeconds,
  startAudioPause,
} from "./audio-pause.js";
export type { AudioPauseState, NoAudioPause, RunningAudioPause } from "./audio-pause.js";
export { blinkPhase } from "./blink.js";
export { limitViolation } from "./limit-check.js";
export type { AlarmLimit, AlarmLimits, LimitSide } from "./limit-check.js";
