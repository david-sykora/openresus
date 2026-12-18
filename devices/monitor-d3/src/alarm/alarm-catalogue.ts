import type { AlarmPriority } from "@openresus/device-sdk/alarms";

import { entryOf } from "../lookup.js";

import type { MessageKey } from "../messages/message-catalogue.js";

/** The rows of the `Para. Alarm` table (D3-ALM-185): the nine alarm pairs of 05 "Limit alarms". */
export type ParaRowId =
  "hr" | "pr" | "spo2" | "nibpSys" | "nibpMean" | "nibpDia" | "etco2" | "fico2" | "awrr";

/** The rows in the order of the table. */
export const PARA_ROW_IDS: readonly ParaRowId[] = [
  "hr",
  "pr",
  "spo2",
  "nibpSys",
  "nibpMean",
  "nibpDia",
  "etco2",
  "fico2",
  "awrr",
];

/** The level of an alarm: the SDK priorities the device uses (D3-ALM-002). */
export type AlarmLevel = Extract<AlarmPriority, "high" | "medium" | "low">;

/** Physiological (`phys`), technical (`tech`) or special (`special`, "S"; D3-ALM-001, D3-ALM-002). */
export type AlarmKind = "phys" | "tech" | "special";

/** The clearing class of a technical alarm (D3-ALM-145). */
export type AlarmClass = "A" | "B" | "C";

/** The area that shows the message of an alarm; the depleted battery alarm has none (D3-ALM-077). */
export type AlarmArea = "phys" | "tech" | "none";

/** The side of a limit alarm. */
export type LimitSide = "high" | "low";

/** How an alarm gets its onset delay (D3-ALM-050 to D3-ALM-053): none, `ecg.asystoleDelayS` or 4 s. */
export type OnsetRule = "none" | "asystole" | "lethal";

/** The onset delay of `V-Fib/V-Tach`, `V-Tach` and `Vent. Brady` (D3-ALM-051 to D3-ALM-053). */
export const LETHAL_ONSET_MS = 4000;

/** The fixed volume of a special alarm: step 10 of 12 (D3-ALM-078, OQ-2216). */
export const ALARM_S_VOLUME = 10;

/** The level of the row of the `Para. Alarm` table (D3-ALM-035). */
export interface RowLevelSource {
  readonly source: "row";
  readonly row: ParaRowId;
}

/** A fixed level (D3-ALM-043, D3-ALM-056). */
export interface FixedLevelSource {
  readonly source: "fixed";
  readonly level: AlarmLevel;
}

/** The session level of `ECG Lead Off` or of `SpO2 Sensor Off` (D3-ALM-070, D3-ALM-072). */
export interface SessionLevelSource {
  readonly source: "ecgLeadOff" | "spo2SensorOff";
}

/** Where the level of an alarm comes from (D3-ALM-002, D3-ALM-035, D3-ALM-043). */
export type LevelSource = RowLevelSource | FixedLevelSource | SessionLevelSource;

/** One alarm of 05: its kind, texts, level source, class, area, parameter row and onset delay (D3-ALM-001, D3-ALM-002, D3-ALM-011). */
export interface AlarmSpec {
  /** The id of the alarm: the key of its message, or a name where several texts share one instance. */
  readonly id: AlarmId;
  readonly kind: AlarmKind;
  /** The message keys the alarm can show (D3-MSG-020); empty without an area message. */
  readonly messageKeys: readonly MessageKey[];
  readonly area: AlarmArea;
  readonly level: LevelSource;
  /** The clearing class of a technical alarm; `undefined` for physiological and special alarms. */
  readonly alarmClass: AlarmClass | undefined;
  /** The row of the `Para. Alarm` table of a limit alarm. */
  readonly row: ParaRowId | undefined;
  readonly onset: OnsetRule;
  /** An exclusive alarm (D3-ALM-065). */
  readonly exclusive: boolean;
}

/** The ids of the limit alarms: `Too High` and `Too Low` of each row, `FiCO2` only high (D3-ALM-020 to D3-ALM-028). */
export type LimitAlarmId =
  | "hrTooHigh"
  | "hrTooLow"
  | "prTooHigh"
  | "prTooLow"
  | "spo2TooHigh"
  | "spo2TooLow"
  | "nibpSysTooHigh"
  | "nibpSysTooLow"
  | "nibpMeanTooHigh"
  | "nibpMeanTooLow"
  | "nibpDiaTooHigh"
  | "nibpDiaTooLow"
  | "etco2TooHigh"
  | "etco2TooLow"
  | "fico2TooHigh"
  | "awrrTooHigh"
  | "awrrTooLow";

/** The id of an alarm of the catalogue. */
export type AlarmId =
  | LimitAlarmId
  | "spo2Desat"
  | "co2Apnea"
  | "noPulse"
  | "asystole"
  | "vFibVTach"
  | "vTach"
  | "ventBrady"
  | "extremeTachy"
  | "extremeBrady"
  | "ecgLeadOff"
  | "padsPaddlesOff"
  | "spo2SensorOff"
  | "nibpFailure"
  | "ecgNoise"
  | "noBattery"
  | "lowBattery"
  | "batteryDepleted"
  | "padsCableOff"
  | "padsOff"
  | "pacerStoppedAbnormally";

/** A limit alarm and the row of the `Para. Alarm` table it belongs to. */
export interface LimitAlarmRef {
  readonly id: LimitAlarmId;
  readonly row: ParaRowId;
}

/** The limit alarms in the order of 05 (D3-ALM-020 to D3-ALM-028). */
export const LIMIT_ALARMS: readonly LimitAlarmRef[] = [
  { id: "hrTooHigh", row: "hr" },
  { id: "hrTooLow", row: "hr" },
  { id: "prTooHigh", row: "pr" },
  { id: "prTooLow", row: "pr" },
  { id: "spo2TooHigh", row: "spo2" },
  { id: "spo2TooLow", row: "spo2" },
  { id: "nibpSysTooHigh", row: "nibpSys" },
  { id: "nibpSysTooLow", row: "nibpSys" },
  { id: "nibpMeanTooHigh", row: "nibpMean" },
  { id: "nibpMeanTooLow", row: "nibpMean" },
  { id: "nibpDiaTooHigh", row: "nibpDia" },
  { id: "nibpDiaTooLow", row: "nibpDia" },
  { id: "etco2TooHigh", row: "etco2" },
  { id: "etco2TooLow", row: "etco2" },
  { id: "fico2TooHigh", row: "fico2" },
  { id: "awrrTooHigh", row: "awrr" },
  { id: "awrrTooLow", row: "awrr" },
];

function limit(id: LimitAlarmId, row: ParaRowId): AlarmSpec {
  return {
    id,
    kind: "phys",
    messageKeys: [id],
    area: "phys",
    level: { source: "row", row },
    alarmClass: undefined,
    row,
    onset: "none",
    exclusive: false,
  };
}

function physical(
  id: AlarmId,
  messageKey: MessageKey,
  level: AlarmLevel,
  onset: OnsetRule,
  exclusive: boolean,
): AlarmSpec {
  return {
    id,
    kind: "phys",
    messageKeys: [messageKey],
    area: "phys",
    level: { source: "fixed", level },
    alarmClass: undefined,
    row: undefined,
    onset,
    exclusive,
  };
}

function technical(
  id: AlarmId,
  messageKeys: readonly MessageKey[],
  level: LevelSource,
  alarmClass: AlarmClass,
): AlarmSpec {
  return {
    id,
    kind: "tech",
    messageKeys,
    area: "tech",
    level,
    alarmClass,
    row: undefined,
    onset: "none",
    exclusive: false,
  };
}

function special(id: AlarmId, messageKeys: readonly MessageKey[], area: AlarmArea): AlarmSpec {
  return {
    id,
    kind: "special",
    messageKeys,
    area,
    level: { source: "fixed", level: "high" },
    alarmClass: undefined,
    row: undefined,
    onset: "none",
    exclusive: false,
  };
}

const LOW = { source: "fixed", level: "low" } as const satisfies LevelSource;
const HIGH = { source: "fixed", level: "high" } as const satisfies LevelSource;

/** The lead-off texts of D3-ALM-070 and D3-ALM-087: one named electrode, or the general text. */
export const LEAD_OFF_KEYS: readonly MessageKey[] = [
  "ecgLeadOff",
  "ecgRaLeadOff",
  "ecgLaLeadOff",
  "ecgLlLeadOff",
  "ecgVLeadOff",
];

/** The NIBP failure texts of D3-ALM-073 (and `NIBP Measure Failed` of D3-NBP-029, OQ-2471). */
export const NIBP_FAILURE_KEYS: readonly MessageKey[] = [
  "nibpWeakSignal",
  "nibpExcessiveMotion",
  "nibpTimeOut",
  "nibpResetForErr",
  "nibpAirLeak",
  "nibpLooseCuff",
  "nibpMeasureFailed",
];

/** Every alarm of 05 that the device raises (the catalogue test reads kind, level source, class, area, row and onset delay). */
export const ALARM_SPECS: Readonly<Record<AlarmId, AlarmSpec>> = {
  hrTooHigh: limit("hrTooHigh", "hr"),
  hrTooLow: limit("hrTooLow", "hr"),
  prTooHigh: limit("prTooHigh", "pr"),
  prTooLow: limit("prTooLow", "pr"),
  spo2TooHigh: limit("spo2TooHigh", "spo2"),
  spo2TooLow: limit("spo2TooLow", "spo2"),
  nibpSysTooHigh: limit("nibpSysTooHigh", "nibpSys"),
  nibpSysTooLow: limit("nibpSysTooLow", "nibpSys"),
  nibpMeanTooHigh: limit("nibpMeanTooHigh", "nibpMean"),
  nibpMeanTooLow: limit("nibpMeanTooLow", "nibpMean"),
  nibpDiaTooHigh: limit("nibpDiaTooHigh", "nibpDia"),
  nibpDiaTooLow: limit("nibpDiaTooLow", "nibpDia"),
  etco2TooHigh: limit("etco2TooHigh", "etco2"),
  etco2TooLow: limit("etco2TooLow", "etco2"),
  fico2TooHigh: limit("fico2TooHigh", "fico2"),
  awrrTooHigh: limit("awrrTooHigh", "awrr"),
  awrrTooLow: limit("awrrTooLow", "awrr"),
  spo2Desat: physical("spo2Desat", "spo2Desat", "high", "none", true),
  co2Apnea: physical("co2Apnea", "co2Apnea", "high", "none", false),
  noPulse: physical("noPulse", "noPulse", "low", "none", false),
  asystole: physical("asystole", "asystole", "high", "asystole", true),
  vFibVTach: physical("vFibVTach", "vFibVTach", "high", "lethal", true),
  vTach: physical("vTach", "vTach", "high", "lethal", true),
  ventBrady: physical("ventBrady", "ventBrady", "high", "lethal", true),
  extremeTachy: physical("extremeTachy", "extremeTachy", "high", "none", false),
  extremeBrady: physical("extremeBrady", "extremeBrady", "high", "none", false),
  ecgLeadOff: technical("ecgLeadOff", LEAD_OFF_KEYS, { source: "ecgLeadOff" }, "B"),
  padsPaddlesOff: technical("padsPaddlesOff", ["padsPaddlesOff"], LOW, "B"),
  spo2SensorOff: technical("spo2SensorOff", ["spo2SensorOff"], { source: "spo2SensorOff" }, "B"),
  nibpFailure: technical("nibpFailure", NIBP_FAILURE_KEYS, LOW, "A"),
  ecgNoise: technical("ecgNoise", ["ecgNoise"], LOW, "A"),
  noBattery: technical("noBattery", ["noBattery"], LOW, "C"),
  lowBattery: special("lowBattery", ["lowBattery"], "tech"),
  batteryDepleted: special("batteryDepleted", [], "none"),
  padsCableOff: technical("padsCableOff", ["padsCableOff"], HIGH, "C"),
  padsOff: technical("padsOff", ["padsOff"], HIGH, "C"),
  pacerStoppedAbnormally: technical(
    "pacerStoppedAbnormally",
    ["pacerStoppedAbnormally"],
    HIGH,
    "C",
  ),
};

/** The alarms of the catalogue in the order of 05. */
export const ALARM_CATALOGUE: readonly AlarmSpec[] = Object.values(ALARM_SPECS);

/**
 * The catalogue entry of an alarm.
 *
 * @param id - The id of the alarm.
 * @returns Its entry.
 */
export function specOfAlarm(id: AlarmId): AlarmSpec {
  return entryOf(ALARM_SPECS, id);
}

/**
 * Whether a text is an alarm id of the catalogue.
 *
 * @param id - Any text.
 * @returns `true` for an id of the catalogue.
 */
export function isAlarmId(id: string): id is AlarmId {
  return Object.hasOwn(ALARM_SPECS, id);
}
