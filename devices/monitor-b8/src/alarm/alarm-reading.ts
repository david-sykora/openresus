import { instanceOf } from "@openresus/device-sdk/alarms";
import type {
  AlarmDefinition,
  AlarmInput,
  AlarmPriority,
  AlarmSetState,
} from "@openresus/device-sdk/alarms";

import { entryOf } from "../lookup.js";
import { specOfAlarm } from "./alarm-catalogue.js";

import type { AlarmId, AlarmSpec, FixedPriority } from "./alarm-catalogue.js";
import type { AlarmSettings, LatchingSetting } from "./alarm-settings.js";

/**
 * How an alarm may exist at one evaluation:
 * - `on`: it is raised while its condition holds;
 * - `off`: its alarm is switched off (`Alarm Off`), and it ends in any state, also `latched` (B8-ALM-004);
 * - `blocked`: it is disarmed or superseded by another alarm, so it is not raised and an active or acknowledged
 *   one ends without latching, while a latched one stays latched (B8-ALM-055, B8-ALM-041, B8-ALM-064, OQ-1459).
 */
export type AlarmGate = "on" | "off" | "blocked";

/** What the model finds out about one alarm at one evaluation. */
export interface AlarmReading {
  readonly id: AlarmId;
  /** The condition of the alarm holds. */
  readonly condition: boolean;
  /** The priority the alarm has now (B8-ALM-007, B8-ALM-038). */
  readonly priority: FixedPriority;
  readonly gate: AlarmGate;
  /** The critical limit of the same direction is reached: a breakthrough alarm while it is high (B8-ALM-140, OQ-1467). */
  readonly critical?: boolean;
}

/**
 * The factory-independent priority of an alarm: the field of the setup profile or the fixed value
 * (B8-ALM-001, B8-SET-212 to B8-SET-223).
 *
 * @param spec - The row of the catalogue.
 * @param settings - The alarm settings in force.
 * @returns The basic priority.
 */
export function basicPriorityOf(spec: AlarmSpec, settings: AlarmSettings): FixedPriority {
  return spec.priority.kind === "fixed"
    ? spec.priority.priority
    : entryOf(settings.priority, spec.priority.field);
}

/**
 * Whether an alarm latches (B8-ALM-144, B8-ALM-146, B8-ALM-076): `highOnly` latches the
 * physiological alarms of high priority, `all` every physiological alarm, `none` no alarm; a
 * technical alarm never latches.
 *
 * @param latching - The setting `alarms.latching`.
 * @param spec - The row of the catalogue.
 * @param priority - The priority the alarm had while it was active.
 * @returns `true` when the alarm latches when its condition ends.
 */
export function latchesAt(
  latching: LatchingSetting,
  spec: AlarmSpec,
  priority: AlarmPriority,
): boolean {
  if (spec.kind === "technical") {
    return false;
  }
  return latching === "all" || (latching === "highOnly" && priority === "high");
}

/**
 * The priority an alarm has in an evaluation: the priority of its reading while its condition
 * holds, and the priority it had while it was active once the condition has ended, so that a
 * latched alarm keeps the colour and the tone it had (B8-ALM-144, OQ-1460).
 */
function heldPriority(reading: AlarmReading, previous: AlarmSetState): AlarmPriority {
  return reading.gate === "on" && reading.condition
    ? reading.priority
    : (instanceOf(previous, reading.id)?.priority ?? reading.priority);
}

/**
 * The input of the evaluator for a reading (AI16, AI17): an alarm that is `off` is disabled; a
 * `blocked` one is disabled unless it is latched, so that it ends without latching.
 *
 * @param reading - The reading.
 * @param previous - The alarm state before.
 * @returns The input.
 */
export function inputOfReading(reading: AlarmReading, previous: AlarmSetState): AlarmInput {
  const { id } = reading;
  const priority = heldPriority(reading, previous);
  switch (reading.gate) {
    case "on":
      return { id, condition: reading.condition, enabled: true, priority };
    case "off":
      return { id, condition: false, enabled: false, priority };
    case "blocked":
      return {
        id,
        condition: false,
        enabled: instanceOf(previous, id)?.status === "latched",
        priority,
      };
  }
}

/**
 * The definition of an alarm for an evaluation: its onset delay and whether it latches, decided
 * with the priority it had while it was active (OQ-1460).
 *
 * @param reading - The reading.
 * @param previous - The alarm state before.
 * @param latching - The setting `alarms.latching`.
 * @returns The definition.
 */
export function definitionOfReading(
  reading: AlarmReading,
  previous: AlarmSetState,
  latching: LatchingSetting,
): AlarmDefinition {
  const spec = specOfAlarm(reading.id);
  return {
    id: reading.id,
    onsetDelayMs: spec.onsetDelayMs,
    latches: latchesAt(latching, spec, heldPriority(reading, previous)),
  };
}
