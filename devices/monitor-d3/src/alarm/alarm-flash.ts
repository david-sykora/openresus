import { blinkPhase } from "@openresus/device-sdk/alarms";

import type { LimitSide, ParaRowId } from "./alarm-catalogue.js";
import type { AlarmPresentation, PresentedAlarm } from "./alarm-presentation.js";

/** A flashing numeric is drawn for 500 ms (D3-ALM-105, OQ-2208). */
export const ALARM_NUMERIC_FLASH_ON_MS = 500;
/** A flashing numeric is not drawn for 500 ms (D3-ALM-105, OQ-2208). */
export const ALARM_NUMERIC_FLASH_OFF_MS = 500;

/** The numerics of the rows of the table (D3-ALM-106). */
export type FlashTarget = ParaRowId;

/** One flashing numeric and, for a limit alarm, the violated limit (D3-ALM-105). */
export interface FlashingNumeric {
  readonly target: FlashTarget;
  /** The limit that flashes with the numeric; `undefined` for `SpO2 Desat` and `CO2 Apnea`. */
  readonly side: LimitSide | undefined;
  /** The time the alarm became active: the drawn phase starts there. */
  readonly sinceMs: number;
}

/** The target of the alarms that flash something besides the limit alarms (D3-ALM-107). */
function targetOf(alarm: PresentedAlarm): FlashTarget | undefined {
  if (alarm.id === "spo2Desat") {
    return "spo2";
  }
  return alarm.id === "co2Apnea" ? "awrr" : alarm.row;
}

/** The side of the limit of a limit alarm: `...TooHigh` or `...TooLow`. */
function sideOf(alarm: PresentedAlarm): LimitSide | undefined {
  if (alarm.row === undefined) {
    return undefined;
  }
  return alarm.id.endsWith("TooHigh") ? "high" : "low";
}

/**
 * The numerics that flash (D3-ALM-105 to D3-ALM-108): a presented limit alarm, `SpO2 Desat` and
 * `CO2 Apnea` that are active or acknowledged by `Alarm Reset`. A latched alarm and an alarm that is
 * not presented (paused, off, AED) flash nothing; derived alarms, `No Pulse` and technical alarms
 * flash nothing.
 *
 * @param presentation - The presentation of the alarms.
 * @returns The flashing numerics.
 */
export function flashingOf(presentation: AlarmPresentation): readonly FlashingNumeric[] {
  return presentation.alarms.flatMap((alarm): readonly FlashingNumeric[] => {
    const target = alarm.kind === "phys" && alarm.presented ? targetOf(alarm) : undefined;
    const holds = alarm.status === "active" || alarm.status === "acknowledged";
    return target === undefined || !holds
      ? []
      : [{ target, side: sideOf(alarm), sinceMs: alarm.activeSinceMs }];
  });
}

/**
 * Whether a flashing numeric is in its not drawn phase (D3-ALM-105, D3-SCR-044).
 *
 * @param flashing - The flashing numeric.
 * @param nowMs - The session clock.
 * @returns `true` while the numeric and its limit are hidden.
 */
export function isFlashHidden(flashing: FlashingNumeric, nowMs: number): boolean {
  return !blinkPhase(
    ALARM_NUMERIC_FLASH_ON_MS,
    ALARM_NUMERIC_FLASH_OFF_MS,
    flashing.sinceMs,
    nowMs,
  );
}

/**
 * The next time any flashing numeric changes its phase.
 *
 * @param flashing - The flashing numerics.
 * @param nowMs - The session clock.
 * @returns A time after `nowMs`, or `undefined` without a flashing numeric.
 */
export function nextFlashEdgeMs(
  flashing: readonly FlashingNumeric[],
  nowMs: number,
): number | undefined {
  const edges = flashing.map((item) =>
    nowMs < item.sinceMs
      ? item.sinceMs
      : item.sinceMs +
        (Math.floor((nowMs - item.sinceMs) / ALARM_NUMERIC_FLASH_ON_MS) + 1) *
          ALARM_NUMERIC_FLASH_ON_MS,
  );
  return edges.length === 0 ? undefined : Math.min(...edges);
}
