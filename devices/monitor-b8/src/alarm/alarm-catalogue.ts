import type { AlarmPriority } from "@openresus/device-sdk/alarms";

import { entryOf } from "../lookup.js";

import type { MessageKey } from "../messages/message-catalogue.js";

/**
 * The alarms of MonitorB8 (05, "Physiological alarms" and "Technical alarms"): one id per alarm
 * text, which is also the key of its message in the catalogue of 12 (B8-ALM-001, B8-MSG-009).
 */
export const ALARM_IDS = [
  "tachy",
  "brady",
  "spo2High",
  "spo2Low",
  "prHigh",
  "prLow",
  "nibpSysHigh",
  "nibpSysLow",
  "nibpDiaHigh",
  "nibpDiaLow",
  "nibpMeanHigh",
  "nibpMeanLow",
  "etco2High",
  "etco2Low",
  "rrCo2High",
  "rrCo2Low",
  "apneaCo2",
  "t1High",
  "t1Low",
  "asystole",
  "vfibVtach",
  "vtach",
  "leadsOff",
  "spo2ProbeOff",
  "noSpo2Pulse",
  "checkSampleLine",
  "checkNibp",
  "nibpAirLeakageAlarm",
  "nibpCuffOcclusion",
  "nibpCuffLooseAlarm",
] as const satisfies readonly MessageKey[];

/** The id of an alarm. */
export type AlarmId = (typeof ALARM_IDS)[number];

/** The NIBP limit alarms, which a pause key press ends until the next NIBP result (B8-ALM-124). */
export const NIBP_LIMIT_IDS = [
  "nibpSysHigh",
  "nibpSysLow",
  "nibpDiaHigh",
  "nibpDiaLow",
  "nibpMeanHigh",
  "nibpMeanLow",
] as const satisfies readonly AlarmId[];

/** A physiological alarm comes from a value or a rhythm, a technical one from a sensor, line or measurement problem (B8-ALM-001). */
export type AlarmKind = "physiological" | "technical";

/** The kinds in the order of the alarm area: physiological before technical within one priority (B8-ALM-081). */
export const ALARM_KIND_ORDER: readonly AlarmKind[] = ["physiological", "technical"];

/** The numeric that an alarm gives its alarm box (B8-ALM-093, OQ-1255). */
export type BoxTarget = "hr" | "spo2" | "pr" | "nibp" | "etco2" | "rr" | "t1";

/** The priority fields of the group `alarms.priority` of the setup profile (B8-SET-212 to B8-SET-223). */
export type PriorityField =
  | "tachy"
  | "brady"
  | "vTach"
  | "leadsOff"
  | "spo2High"
  | "spo2Low"
  | "spo2ProbeOff"
  | "nibp"
  | "co2"
  | "rrCo2"
  | "apneaCo2"
  | "temperature";

/** The priority of an alarm without an informational level: the alarm area ranks these (B8-ALM-011). */
export type FixedPriority = "high" | "medium" | "low";

/** Where the priority of an alarm comes from: a field of the setup profile or a fixed value (B8-ALM-001). */
export type PrioritySource = FieldPriority | FixedPrioritySource;

/** The priority is a field of the setup profile (B8-SET-212 to B8-SET-223). */
export interface FieldPriority {
  readonly kind: "field";
  readonly field: PriorityField;
}

/** The priority is fixed and no setting changes it (B8-ALM-035, B8-ALM-036, B8-ALM-072, B8-ALM-073, B8-ALM-078). */
export interface FixedPrioritySource {
  readonly kind: "fixed";
  readonly priority: FixedPriority;
}

/** One row of the catalogue of alarms. */
export interface AlarmSpec {
  readonly id: AlarmId;
  readonly kind: AlarmKind;
  /** The numeric that gets the alarm box; `undefined` for a technical alarm (B8-ALM-095). */
  readonly box: BoxTarget | undefined;
  readonly priority: PrioritySource;
  /** The time the condition must hold before the alarm is active (B8-ALM-062, B8-ALM-071). */
  readonly onsetDelayMs: number;
}

/** A row without its id: the key of the table is the id. */
type AlarmRow = Omit<AlarmSpec, "id">;

/** The time a sensor-off alarm and a derived arrhythmia alarm wait (B8-ALM-062, B8-ALM-071). */
export const ONSET_DELAY_MS = 5000;

function field(name: PriorityField): PrioritySource {
  return { kind: "field", field: name };
}

function fixed(priority: FixedPriority): PrioritySource {
  return { kind: "fixed", priority };
}

function physiological(box: BoxTarget, priority: PrioritySource, onsetDelayMs = 0): AlarmRow {
  return { kind: "physiological", box, priority, onsetDelayMs };
}

function technical(priority: PrioritySource, onsetDelayMs = 0): AlarmRow {
  return { kind: "technical", box: undefined, priority, onsetDelayMs };
}

/**
 * The rows of the catalogue (B8-ALM-020 to B8-ALM-037, B8-ALM-070 to B8-ALM-073, B8-ALM-078).
 * `Apnea (CO2)` has no delay of its own because the CO2 channel of 04 counts the apnea limit
 * (B8-CO2-012, OQ-1462).
 */
const ROWS: Readonly<Record<AlarmId, AlarmRow>> = {
  tachy: physiological("hr", field("tachy")),
  brady: physiological("hr", field("brady")),
  spo2High: physiological("spo2", field("spo2High")),
  spo2Low: physiological("spo2", field("spo2Low")),
  prHigh: physiological("pr", field("tachy")),
  prLow: physiological("pr", field("brady")),
  nibpSysHigh: physiological("nibp", field("nibp")),
  nibpSysLow: physiological("nibp", field("nibp")),
  nibpDiaHigh: physiological("nibp", field("nibp")),
  nibpDiaLow: physiological("nibp", field("nibp")),
  nibpMeanHigh: physiological("nibp", field("nibp")),
  nibpMeanLow: physiological("nibp", field("nibp")),
  etco2High: physiological("etco2", field("co2")),
  etco2Low: physiological("etco2", field("co2")),
  rrCo2High: physiological("rr", field("rrCo2")),
  rrCo2Low: physiological("rr", field("rrCo2")),
  apneaCo2: physiological("rr", field("apneaCo2")),
  t1High: physiological("t1", field("temperature")),
  t1Low: physiological("t1", field("temperature")),
  asystole: physiological("hr", fixed("high"), ONSET_DELAY_MS),
  vfibVtach: physiological("hr", fixed("high"), ONSET_DELAY_MS),
  vtach: physiological("hr", field("vTach"), ONSET_DELAY_MS),
  leadsOff: technical(field("leadsOff")),
  spo2ProbeOff: technical(field("spo2ProbeOff"), ONSET_DELAY_MS),
  noSpo2Pulse: technical(fixed("medium")),
  checkSampleLine: technical(fixed("medium")),
  checkNibp: technical(fixed("low")),
  nibpAirLeakageAlarm: technical(fixed("low")),
  nibpCuffOcclusion: technical(fixed("low")),
  nibpCuffLooseAlarm: technical(fixed("low")),
};

/**
 * The row of an alarm in the catalogue.
 *
 * @param id - The alarm.
 * @returns Its row.
 */
export function specOfAlarm(id: AlarmId): AlarmSpec {
  return { id, ...entryOf(ROWS, id) };
}

/** Every alarm of the device with its kind, box target, priority source and onset delay. */
export const ALARM_CATALOGUE: readonly AlarmSpec[] = ALARM_IDS.map(specOfAlarm);

/**
 * Whether a string is the id of an alarm.
 *
 * @param id - The string.
 * @returns `true` for an id of {@link ALARM_IDS}.
 */
export function isAlarmId(id: string): id is AlarmId {
  return ALARM_IDS.some((known) => known === id);
}

/**
 * A priority of the evaluator as a priority of an alarm of the device: the informational level
 * belongs to messages and no alarm of the device has it (B8-ALM-001, B8-ALM-011).
 *
 * @param priority - The priority of an instance.
 * @returns `high`, `medium` or `low`; `low` for `informational`.
 */
export function fixedPriorityOf(priority: AlarmPriority): FixedPriority {
  return priority === "informational" ? "low" : priority;
}
