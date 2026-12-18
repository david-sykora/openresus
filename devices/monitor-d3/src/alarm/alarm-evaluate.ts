import { evaluateAlarms, instanceOf } from "@openresus/device-sdk/alarms";
import type { AlarmDefinition, AlarmInput, AlarmSetState } from "@openresus/device-sdk/alarms";

import { LIMIT_ALARMS, specOfAlarm } from "./alarm-catalogue.js";
import { limitReading } from "./alarm-limits.js";
import { derivedReadings, otherPhysiologicalReadings } from "./alarm-physiological.js";
import { technicalReadings } from "./alarm-technical.js";

import type { AlarmId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmReading } from "./alarm-reading.js";
import type { AlarmSettings } from "./alarm-settings.js";

/** What one evaluation needs besides the previous instances. */
export interface EvaluationInput {
  readonly facts: AlarmFacts;
  readonly settings: AlarmSettings;
  /** Physiological alarms are presented in the alarm state: only then they latch (D3-ALM-133). */
  readonly latchesPhysiological: boolean;
  readonly nowMs: number;
}

/** The result of one evaluation: the instances and the readings they came from. */
export interface Evaluation {
  readonly set: AlarmSetState;
  readonly readings: readonly AlarmReading[];
}

const LETHAL_IDS: readonly AlarmId[] = ["asystole", "vFibVTach", "vTach", "ventBrady"];
const EXTREME_IDS: readonly AlarmId[] = ["extremeTachy", "extremeBrady"];
const APNEA_SUPPRESSED_IDS: readonly AlarmId[] = ["awrrTooLow", "etco2TooLow"];
const SPO2_ALARM_IDS: readonly AlarmId[] = ["spo2TooHigh", "spo2TooLow", "spo2Desat", "noPulse"];
const FIRST_GROUP_IDS: readonly AlarmId[] = [...LETHAL_IDS, "spo2Desat", "co2Apnea"];

function definitionOf(reading: AlarmReading, input: EvaluationInput): AlarmDefinition {
  const latches = specOfAlarm(reading.id).kind === "phys" && input.settings.latching;
  return {
    id: reading.id,
    onsetDelayMs: reading.onsetDelayMs,
    latches: latches && input.latchesPhysiological,
  };
}

function inputOf(reading: AlarmReading): AlarmInput {
  return {
    id: reading.id,
    condition: reading.condition,
    enabled: reading.enabled,
    priority: reading.level,
  };
}

function evaluateGroup(
  readings: readonly AlarmReading[],
  previous: AlarmSetState,
  input: EvaluationInput,
): AlarmSetState {
  return evaluateAlarms(
    readings.map((reading) => definitionOf(reading, input)),
    readings.map(inputOf),
    previous,
    input.nowMs,
  ).state;
}

/** Whether an instance holds its alarm: active or acknowledged, not pending and not latched. */
function holds(set: AlarmSetState, ids: readonly AlarmId[]): boolean {
  return set.instances.some(
    (instance) =>
      ids.some((id) => id === instance.id) &&
      (instance.status === "active" || instance.status === "acknowledged"),
  );
}

/**
 * The SpO2 alarms keep the state they had while `NIBP Simul` is on and a measurement runs
 * (D3-ALM-216): none starts or ends; a latched one stays latched.
 */
function heldReading(reading: AlarmReading, previous: AlarmSetState, held: boolean): AlarmReading {
  if (!held || !SPO2_ALARM_IDS.includes(reading.id)) {
    return reading;
  }
  const status = instanceOf(previous, reading.id)?.status;
  return { ...reading, condition: status === "active" || status === "acknowledged" };
}

function suppressed(reading: AlarmReading, first: AlarmSetState): AlarmReading {
  const apnea = holds(first, ["co2Apnea"]);
  const desat = holds(first, ["spo2Desat"]);
  const lethal = holds(first, LETHAL_IDS);
  const off =
    (lethal && EXTREME_IDS.includes(reading.id)) ||
    (apnea && APNEA_SUPPRESSED_IDS.includes(reading.id)) ||
    (desat && reading.id === "spo2TooLow");
  return off ? { ...reading, enabled: false } : reading;
}

function allReadings(facts: AlarmFacts, settings: AlarmSettings): readonly AlarmReading[] {
  return [
    ...derivedReadings(facts),
    ...otherPhysiologicalReadings(facts, settings),
    ...LIMIT_ALARMS.map((ref) => limitReading(ref, facts, settings)),
    ...technicalReadings(facts, settings),
  ];
}

/**
 * Evaluates every alarm with the SDK evaluator (D3-ALM-011): the lethal alarms, `SpO2 Desat` and
 * `CO2 Apnea` first, then the rest with the suppressions that follow from the first group
 * (D3-ALM-033, D3-ALM-034, D3-ALM-060).
 *
 * @param previous - The instances before.
 * @param input - The facts, the settings and the clock.
 * @returns The instances after and the readings.
 */
export function evaluateAlarmSet(previous: AlarmSetState, input: EvaluationInput): Evaluation {
  const held = input.facts.spo2Held;
  const readings = allReadings(input.facts, input.settings).map((reading) =>
    heldReading(reading, previous, held),
  );
  const first = readings.filter((reading) => FIRST_GROUP_IDS.includes(reading.id));
  const firstSet = evaluateGroup(first, previous, input);
  const rest = readings
    .filter((reading) => !FIRST_GROUP_IDS.includes(reading.id))
    .map((reading) => suppressed(reading, firstSet));
  const restSet = evaluateGroup(rest, previous, input);
  return {
    set: { instances: [...firstSet.instances, ...restSet.instances] },
    readings: [...first, ...rest],
  };
}

/**
 * The next time at which an instance changes without any change of the inputs: a pending alarm
 * becomes active when its onset delay has run out. Only times after `nowMs` count, so a wake-up
 * never repeats the instant it handles.
 *
 * @param evaluation - The evaluation just made.
 * @param nowMs - The time of the evaluation.
 * @returns The next due time, or `undefined`.
 */
export function onsetDeadline(evaluation: Evaluation, nowMs: number): number | undefined {
  const due = evaluation.set.instances.flatMap((instance) => {
    const reading = evaluation.readings.find((candidate) => candidate.id === instance.id);
    return instance.status === "pending" && reading !== undefined
      ? [instance.conditionSinceMs + reading.onsetDelayMs]
      : [];
  });
  const next = due.filter((time) => time > nowMs);
  return next.length === 0 ? undefined : Math.min(...next);
}
