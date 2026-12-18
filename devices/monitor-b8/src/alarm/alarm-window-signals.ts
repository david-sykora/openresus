import { ALARM_PRIORITIES } from "@openresus/device-sdk/alarms";

import { entryOf } from "../lookup.js";
import { flashIsOn, nextFlashEdgeMs } from "./alarm-flash.js";

import type { AlarmId, FixedPriority } from "./alarm-catalogue.js";
import type { RankedAlarm } from "./alarm-list.js";

/** The numerics that can carry an alarm box (B8-ALM-093); the NIBP window has two value lines (OQ-1471). */
export interface WindowAlarms {
  readonly hr: FixedPriority | undefined;
  readonly spo2: FixedPriority | undefined;
  /** The PR line of the SpO2 window. */
  readonly pr: FixedPriority | undefined;
  readonly etco2: FixedPriority | undefined;
  /** The RR line of the CO2 window. */
  readonly rr: FixedPriority | undefined;
  readonly t1: FixedPriority | undefined;
  /** The line of the NIBP window with the systolic and diastolic values. */
  readonly nibpSysDia: FixedPriority | undefined;
  /** The line of the NIBP window with the mean value. */
  readonly nibpMean: FixedPriority | undefined;
}

/** No numeric carries an alarm box. */
export const NO_WINDOW_ALARMS: WindowAlarms = {
  hr: undefined,
  spo2: undefined,
  pr: undefined,
  etco2: undefined,
  rr: undefined,
  t1: undefined,
  nibpSysDia: undefined,
  nibpMean: undefined,
};

/** The alarms of the NIBP mean value, which box the mean line (OQ-1471). */
const NIBP_MEAN_IDS: readonly AlarmId[] = ["nibpMeanHigh", "nibpMeanLow"];

/** An alarm that draws its box: active or acknowledged, not latched (B8-ALM-090, B8-ALM-094). */
function drawsBox(alarm: RankedAlarm): boolean {
  return alarm.status === "active" || alarm.status === "acknowledged";
}

/** The alarms of the highest priority among them, and that priority; `undefined` for none. */
interface Decisive {
  readonly priority: FixedPriority;
  /** When the oldest of them became active: the phase of the flash starts there (OQ-1469). */
  readonly startedAtMs: number;
}

/**
 * The priority that decides colour and flash among alarms (B8-ALM-092) and the start of the flash
 * phase: the oldest alarm of that priority (OQ-1469).
 *
 * @param alarms - The alarms that count.
 * @returns The decisive priority and start, or `undefined` without an alarm.
 */
export function decisiveOf(alarms: readonly RankedAlarm[]): Decisive | undefined {
  const priority = ALARM_PRIORITIES.find((candidate) =>
    alarms.some((alarm) => alarm.priority === candidate),
  );
  if (priority === undefined || priority === "informational") {
    return undefined;
  }
  const sameKind = alarms.filter((alarm) => alarm.priority === priority);
  return { priority, startedAtMs: Math.min(...sameKind.map((alarm) => alarm.activeSinceMs)) };
}

/** The alarm box of the alarms of one numeric in its current phase: the priority while the box is on, `undefined` in the off phase. */
function boxOf(alarms: readonly RankedAlarm[], nowMs: number): FixedPriority | undefined {
  const decisive = decisiveOf(alarms.filter(drawsBox));
  return decisive !== undefined && flashIsOn(decisive.priority, decisive.startedAtMs, nowMs)
    ? decisive.priority
    : undefined;
}

/** Which alarms box which numeric (B8-ALM-093, OQ-1471). */
const NUMERICS: Readonly<Record<keyof WindowAlarms, (alarm: RankedAlarm) => boolean>> = {
  hr: (alarm) => alarm.box === "hr",
  spo2: (alarm) => alarm.box === "spo2",
  pr: (alarm) => alarm.box === "pr",
  etco2: (alarm) => alarm.box === "etco2",
  rr: (alarm) => alarm.box === "rr",
  t1: (alarm) => alarm.box === "t1",
  nibpSysDia: (alarm) => alarm.box === "nibp" && !NIBP_MEAN_IDS.includes(alarm.id),
  nibpMean: (alarm) => alarm.box === "nibp" && NIBP_MEAN_IDS.includes(alarm.id),
};

/**
 * The alarm boxes of the windows at a time (B8-ALM-090 to B8-ALM-095): per numeric the highest
 * priority among its active and acknowledged alarms, in the on phase of its flash; the off phase and
 * no alarm give `undefined`, the normal look. Technical alarms have no numeric (B8-ALM-095).
 *
 * @param alarms - The ranked alarms.
 * @param nowMs - The time of the clock.
 * @returns The box of every numeric.
 */
export function windowAlarmsOf(alarms: readonly RankedAlarm[], nowMs: number): WindowAlarms {
  const of = (numeric: keyof WindowAlarms): FixedPriority | undefined =>
    boxOf(alarms.filter(entryOf(NUMERICS, numeric)), nowMs);
  return {
    hr: of("hr"),
    spo2: of("spo2"),
    pr: of("pr"),
    etco2: of("etco2"),
    rr: of("rr"),
    t1: of("t1"),
    nibpSysDia: of("nibpSysDia"),
    nibpMean: of("nibpMean"),
  };
}

/**
 * The next time a box changes its phase (B8-ALM-091): the nearest next edge of the flash of the
 * numerics that have a flashing alarm.
 *
 * @param alarms - The ranked alarms.
 * @param nowMs - The time of the clock.
 * @returns The nearest edge after `nowMs`, or `undefined` while nothing flashes.
 */
export function nextWindowEdgeMs(
  alarms: readonly RankedAlarm[],
  nowMs: number,
): number | undefined {
  const edges = Object.values(NUMERICS).flatMap((belongs) => {
    const decisive = decisiveOf(alarms.filter(drawsBox).filter(belongs));
    const edge =
      decisive === undefined
        ? undefined
        : nextFlashEdgeMs(decisive.priority, decisive.startedAtMs, nowMs);
    return edge === undefined ? [] : [edge];
  });
  return edges.length === 0 ? undefined : Math.min(...edges);
}
