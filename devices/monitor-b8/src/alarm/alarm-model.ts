import { EMPTY_ALARM_STATE, evaluateAlarms } from "@openresus/device-sdk/alarms";
import type { AlarmEvaluation, AlarmSetState } from "@openresus/device-sdk/alarms";

import { advanceArming, armedOf, armingDeadline, FRESH_ARMING } from "./alarm-arming.js";
import { NIBP_LIMIT_IDS, isAlarmId, specOfAlarm } from "./alarm-catalogue.js";
import { alarmFactsOf } from "./alarm-facts.js";
import { definitionOfReading, inputOfReading } from "./alarm-reading.js";
import { alarmSettingsOf } from "./alarm-settings.js";
import { criticalIdsOf, settleAudio } from "./alarm-settling.js";
import { pauseEndsAtMs } from "./audio-pause.js";
import { FRESH_AUDIO } from "./audio-state.js";
import { lethalReadings } from "./lethal-readings.js";
import { limitReadings } from "./limit-readings.js";
import { EMPTY_RATES, recordRates } from "./rate-history.js";
import { technicalReadings } from "./technical-readings.js";
import { vtachForceDueMs, vtachForced } from "./vtach-force.js";

import type { Arming } from "./alarm-arming.js";
import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts, AlarmSource } from "./alarm-facts.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { LatchingSetting } from "./alarm-settings.js";
import type { AudioState } from "./audio-state.js";
import type { RateHistory } from "./rate-history.js";

/** Everything the alarm system remembers; it starts fresh at every switch-on and after standby (B8-ALM-005, B8-ALM-202). */
export interface AlarmsState {
  /** The alarms are evaluated: the normal screen shows, with or without a panel (B8-ALM-010). */
  readonly running: boolean;
  /** The clock time of the last evaluation. */
  readonly at: number;
  readonly arming: Arming;
  /** The alarm instances of the SDK evaluator: only alarms that are not inactive. */
  readonly set: AlarmSetState;
  /** The alarms whose priority rose in the last evaluation, for the breakthrough rule (B8-ALM-007). */
  readonly escalated: readonly string[];
  /** The pause, the critical alarms and the counters of the tone request (05, "Audible signals"). */
  readonly audio: AudioState;
  /** The displayed HR and PR of the last seconds, for the average of `Auto Limits` (B8-ALM-191, OQ-1478). */
  readonly rates: RateHistory;
}

/** The alarms of a device that is off, in standby or starting: none, no arming (B8-ALM-010, B8-ALM-200, B8-ALM-202). */
export const IDLE_ALARMS: AlarmsState = {
  running: false,
  at: 0,
  arming: FRESH_ARMING,
  set: EMPTY_ALARM_STATE,
  escalated: [],
  audio: FRESH_AUDIO,
  rates: EMPTY_RATES,
};

/** The derived arrhythmia alarms: while one of them is active `Tachy` and `Brady` are not raised (B8-ALM-064). */
const DERIVED_IDS: readonly AlarmId[] = ["asystole", "vfibVtach", "vtach"];

function evaluateGroup(
  readings: readonly AlarmReading[],
  previous: AlarmSetState,
  latching: LatchingSetting,
  nowMs: number,
): AlarmEvaluation {
  return evaluateAlarms(
    readings.map((reading) => definitionOfReading(reading, previous, latching)),
    readings.map((reading) => inputOfReading(reading, previous)),
    previous,
    nowMs,
  );
}

/** Whether an alarm holds a signal that keeps lower alarms away: active or acknowledged, not pending, latched or deactivated. */
function holds(set: AlarmSetState, ids: readonly string[]): boolean {
  return set.instances.some(
    (instance) =>
      ids.includes(instance.id) &&
      (instance.status === "active" || instance.status === "acknowledged"),
  );
}

/**
 * The alarms that are not raised because another is active (B8-ALM-041, B8-ALM-064, OQ-1222): `Tachy`
 * and `Brady` while a derived arrhythmia alarm is active, `RR (CO2) Low` and `EtCO2 low` while
 * `Apnea (CO2)` is; and the NIBP limit alarms while the NIBP result is the one whose alarms a pause
 * key press ended (B8-ALM-124, OQ-1470).
 *
 * @param lethal - The state of the derived arrhythmia alarms and `Apnea (CO2)` after this evaluation.
 * @param audio - The sound state, which remembers the NIBP result whose alarms ended.
 * @param facts - The facts of the moment.
 * @returns The ids of the superseded alarms.
 */
function supersededBy(
  lethal: AlarmSetState,
  audio: AudioState,
  facts: AlarmFacts,
): ReadonlySet<AlarmId> {
  const nibpEnded =
    audio.nibpEndedAtMs !== undefined && audio.nibpEndedAtMs === facts.nibpResultAtMs;
  return new Set<AlarmId>([
    ...(holds(lethal, DERIVED_IDS) ? (["tachy", "brady"] as const) : []),
    ...(holds(lethal, ["apneaCo2"]) ? (["rrCo2Low", "etco2Low"] as const) : []),
    ...(nibpEnded ? NIBP_LIMIT_IDS : []),
  ]);
}

/**
 * Evaluates every alarm at a time (B8-ALM-001 to B8-ALM-078): the facts of the device, the arming,
 * the derived arrhythmia alarms and `Apnea (CO2)` first, then the limit and the technical alarms
 * with the superseding rules applied. A pure function of the state, the source and the time, as
 * the channels of 04 are.
 *
 * @param previous - The alarms before.
 * @param source - The channels, the NIBP, the patient and the settings in force.
 * @param nowMs - The time of the clock.
 * @returns The new alarms; idle alarms stay idle.
 */
export function evaluateDeviceAlarms(
  previous: AlarmsState,
  source: AlarmSource,
  nowMs: number,
): AlarmsState {
  if (!previous.running) {
    return previous;
  }
  const alarms = alarmSettingsOf(source.settings);
  const facts = alarmFactsOf(source, nowMs);
  const arming = advanceArming(previous.arming, facts, nowMs);
  const armed = armedOf(arming, facts, nowMs);
  const forced = vtachForced(previous.set, alarms, facts, nowMs);
  const lethal = evaluateGroup(
    lethalReadings(alarms, facts, armed, forced, source.apneaAlarmOn),
    previous.set,
    alarms.latching,
    nowMs,
  );
  const readings = [
    ...limitReadings(alarms, facts, armed, supersededBy(lethal.state, previous.audio, facts)),
    ...technicalReadings(alarms, facts, arming),
  ];
  const rest = evaluateGroup(readings, previous.set, alarms.latching, nowMs);
  return settleAudio(
    {
      running: true,
      at: nowMs,
      arming,
      set: { instances: [...lethal.state.instances, ...rest.state.instances] },
      escalated: [...lethal.escalated, ...rest.escalated],
      audio: previous.audio,
      rates: recordRates(previous.rates, nowMs, facts.hr, facts.pr),
    },
    criticalIdsOf(readings),
    alarms.audioOffGroup,
    nowMs,
  );
}

/**
 * The alarms when the normal screen appears: every arming criterion unmet, no alarm (B8-ALM-005),
 * evaluated once for the patient who is there.
 *
 * @param source - The channels, the NIBP, the patient and the settings in force.
 * @param nowMs - The time of the clock.
 * @returns The alarms.
 */
export function startAlarms(source: AlarmSource, nowMs: number): AlarmsState {
  return evaluateDeviceAlarms({ ...IDLE_ALARMS, running: true, at: nowMs }, source, nowMs);
}

/**
 * The next time the alarms change by the passing of time: an arming criterion that is met, an
 * onset delay that runs out, the end of a pause (B8-ALM-128), the reminder (B8-ALM-117) or the 30 s
 * of a `V Tach` below high (B8-ALM-148).
 *
 * @param state - The alarms.
 * @param nowMs - The time of the clock.
 * @returns A time after `nowMs`, or `undefined` for none.
 */
export function alarmsDeadline(state: AlarmsState, nowMs: number): number | undefined {
  if (!state.running) {
    return undefined;
  }
  const times = [
    armingDeadline(state.arming, nowMs),
    pauseEndsAtMs(state.audio.pause),
    state.audio.reminderDueMs,
    vtachForceDueMs(state.set),
    ...state.set.instances.flatMap((instance) =>
      instance.status === "pending" && isAlarmId(instance.id)
        ? [instance.conditionSinceMs + specOfAlarm(instance.id).onsetDelayMs]
        : [],
    ),
  ].filter((time): time is number => time !== undefined && time > nowMs);
  return times.length === 0 ? undefined : Math.min(...times);
}
